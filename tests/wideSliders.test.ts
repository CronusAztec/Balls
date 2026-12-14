import { describe, expect, it } from "vitest";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { IntlMessageFormat } from "intl-messageformat";
import en from "../messages/en.json";
import pl from "../messages/pl.json"; // --- unlimited-sizes --- (the tooltips that state a slider's range, in every locale)
import es from "../messages/es.json";
import { Slider, SliderTrack, TrackEnds, type Translate } from "@/components/simulator/ControlPrimitives";
import { UnlimitedProvider, WIDE_KEY_NOTCH, WideTrack, rulesForRange, wideInputValue, wideTrackKeyValue, wideTrackValue } from "@/components/simulator/unlimitedSlider";
import { SPREAD_LOG_TRACK } from "@/components/simulator/sections/ChaosFanSection";
import { RANGES, defaultSettings, pastAnyMemoryCeiling, presetToLiveSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, unlimitedSettingKeys, type SimulatorSettings } from "@/lib/settings";
import { PROJECT_FORMAT, buildProject, parseProject, resolveProjectSettings, serializeProject } from "@/lib/project"; // --- review fix --- (a file saved before 1.16.0)
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest"; // (--- uncap-all --- (review fix) modeSettingsOfSettings: a Paddle Keep-Up run)
import { createEngineForSettings } from "@/lib/simulation/finder"; // --- uncap-all --- (review fix) (a Paddle Keep-Up run)
import { PERFECT_SKILL, controllerTopSpeed, planCatch, playedSkill } from "@/lib/physics/modes/paddle"; // --- uncap-all --- (review fix) (the Skill's top)
import { MEMORY_CEILINGS, MEANINGFUL_FLOORS, checkNumber, floorOf, formatCompact, meetsFloor, stepNumber, uncapped } from "@/lib/uncap";
import { LINEAR_SPAN, SLIDER_SPAN, UNLIMITED_SLIDER_CEILING, WIDE_SLIDERS_SAVED_SINCE_KEY, WIDE_TAP_SLOP_PX, hasWideTrack, isBoundedKey, moveWideTap, parseUnlimitedValue, sliderCeiling, sliderPosition, sliderValue, startWideTap, wideSlidersOf, wideTapValue, wideTrackTapValue } from "@/lib/unlimited"; // (--- wide-tap --- WIDE_TAP_SLOP_PX, startWideTap, moveWideTap, wideTapValue, wideTrackTapValue)
import { CAMERA_RANGES, DIP_FACTOR_FLOOR, SLOW_LAG_CEILING_MS, SlowMotion, maxSlowLagMs, resolveCameraSettings, slowMoStretchOf, slowMoTimeScale } from "@/lib/simulation/camera";
import { MODE_IDS } from "@/lib/physics/types"; // --- review fix --- (every section rendered for every mode)
import { MAX_ANTICIPATION_BEATS, planBeatDrop, plannedAnticipation } from "@/lib/simulation/beatDropPlan"; // --- unlimited-sizes --- (the one tooltip range a planner still holds; --- uncap-all --- (review fix) its top)
import { FULL_FIELD_CHAOS, buildBullseyeLayout, fieldChaos } from "@/lib/physics/modes/bullseye"; // --- uncap-all --- (review fix) (Bullseye's full field)
import { MAX_PANE_HP, stageHp } from "@/lib/physics/modes/glass"; // --- unlimited-sizes --- (review fix) (the Hits per Pane tip)
import { resolveBattleSettings } from "@/lib/physics/modes/arenaGames"; // --- unlimited-sizes --- (review fix) (the Battle card)
import { chainCountCeiling, resolveDoublePendulumSettings } from "@/lib/physics/modes/doublePendulum"; // --- unlimited-sizes --- (review fix)
import fs from "node:fs";
import path from "node:path";

/*
 * --- unlimited-sizes --- (plan step 15) Sliders, fields and meaningful floors: Wide sliders is on by default (`inf=0` gives the
 * comfort tracks back) and changes no run; every slider of the panel draws the wide track, named by its setting; an
 * allocating count's track ends at its memory-safety ceiling, a scalar's at 1T; the wide track's input holds the setting's
 * own value across the comfort range; and a value below a slider's start is kept from its meaningful floor up.
 */

// The components are compiled with the classic JSX transform here (tsconfig keeps JSX for Next): React must be global.
(globalThis as { React?: unknown }).React = React;

const controls = en.Controls as Record<string, string>;
const t = ((key: string, values?: Record<string, unknown>) => String(new IntlMessageFormat(controls[key] ?? key, "en").format(values as Record<string, string>))) as unknown as Translate;
const intl = (child: React.ReactElement, wide?: boolean) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>, wide === undefined ? child : createElement(UnlimitedProvider as unknown as React.FC<{ on: boolean }>, { on: wide }, child)));
const slider = (labelKey: string, value: number, range: { min: number; max: number; step: number }, extra: Record<string, unknown> = {}) => createElement(Slider, { t, search: "", matches: () => true, labelKey, value, range, onChange: () => {}, ...extra });

describe("Wide sliders: on by default, the panel's only", () => {
  it("is on in every mode's defaults, travels only as inf=0, still reads an old inf=1 and changes no run", () => {
    for (const mode of ["classic", "multiply", "fightLeague", "paddle", "collide"] as const) {
      const d = defaultSettings(mode);
      expect(d.unlimited).toBe(true);
      expect(settingsToSearchParams(d).get("inf")).toBeNull();
      const off = { ...d, unlimited: false };
      expect(settingsToSearchParams(off).get("inf")).toBe("0");
      expect(settingsFromSearchParams(settingsToSearchParams(off)).unlimited).toBe(false);
      expect(physicsConfigOfSettings(off)).toEqual(physicsConfigOfSettings(d));
    }
    expect(settingsFromSearchParams(new URLSearchParams("mode=classic&inf=1")).unlimited).toBe(true);
    expect(settingsFromSearchParams(new URLSearchParams("mode=classic")).unlimited).toBe(true);
    expect(presetToSettings({ mode: "classic" }).unlimited).toBe(true);
    expect(presetToSettings({ mode: "classic", unlimited: false, slowMotion: true }).unlimited).toBe(false); // (--- review fix --- a save since 1.16.0: it carries the Slow motion switch)
  });

  it("stays on for a preset, project file or batch job saved before 1.16.0, whose off was the old default; a later save keeps its off", () => {
    // (--- review fix --- every save stored `unlimited: false` while off was the default, without the visitor ever turning it
    // off; every save since carries the Slow motion switch, new in 1.16.0)
    expect(WIDE_SLIDERS_SAVED_SINCE_KEY).toBe("slowMotion");
    expect(Object.prototype.hasOwnProperty.call(defaultSettings("classic"), WIDE_SLIDERS_SAVED_SINCE_KEY)).toBe(true);
    const old: Record<string, unknown> = { ...defaultSettings("classic"), wallCount: 12, unlimited: false };
    delete old[WIDE_SLIDERS_SAVED_SINCE_KEY];
    const uploads = { hitSample: false, wallBreakSound: null };
    expect(wideSlidersOf(old)).toBe(true);
    expect(presetToSettings(old as Partial<SimulatorSettings>)).toMatchObject({ unlimited: true, slowMotion: true, wallCount: 12 }); // a saved preset
    expect(presetToLiveSettings(old as Partial<SimulatorSettings>, uploads)).toMatchObject({ unlimited: true, wallCount: 12 }); // a batch job's settings
    expect(resolveProjectSettings(old)).toMatchObject({ unlimited: true, wallCount: 12 });
    const file = parseProject(JSON.stringify({ format: PROJECT_FORMAT, version: 1, name: "Old", settings: old }));
    expect(file.ok && file.project.settings.unlimited).toBe(true); // an Open project of a 1.15 file
    for (const slowMotion of [true, false]) {
      const since = { ...old, slowMotion };
      expect([slowMotion, wideSlidersOf(since)]).toEqual([slowMotion, false]);
      expect(presetToSettings(since as Partial<SimulatorSettings>)).toMatchObject({ unlimited: false, slowMotion, wallCount: 12 });
      expect(presetToLiveSettings(since as Partial<SimulatorSettings>, uploads)).toMatchObject({ unlimited: false, slowMotion });
      expect(resolveProjectSettings(since)).toMatchObject({ unlimited: false, slowMotion });
    }
    // what the page saves today round-trips: a preset ({ ...settings }) and a project file turned off stay off
    const saved = { ...defaultSettings("classic"), unlimited: false };
    expect(presetToSettings(JSON.parse(JSON.stringify(saved))).unlimited).toBe(false);
    const parsed = parseProject(serializeProject(buildProject({ name: "New", settings: saved })));
    expect(parsed.ok && parsed.project.settings.unlimited).toBe(false);
    expect(presetToSettings({ ...saved, unlimited: true }).unlimited).toBe(true);
  });

  it("draws every panel slider's wide track by default, named by its setting, and the comfort track with the switch off", () => {
    const html = intl(slider("ballSpeed", 400, RANGES.ballSpeed));
    expect(html).toContain('data-unlimited-slider="ballSpeed"');
    // (the input holds the value itself inside the comfort range: a tool reads "400", as on a plain track)
    expect(html).toMatch(/type="range"[^>]*value="400"/);
    const off = intl(slider("ballSpeed", 400, RANGES.ballSpeed), false);
    expect(off).not.toContain("data-unlimited-slider");
    expect(off).toMatch(new RegExp(`type="range" min="${RANGES.ballSpeed.min}" max="${RANGES.ballSpeed.max}"`));
    // An inline range widens by its setting's name (the Teams ball count in Grow: 1–2, then the crowd).
    const inline = intl(slider("ballCount", 2, { ...RANGES.ballCount, max: 2 }, { settingKey: "ballCount" }));
    expect(inline).toContain('data-unlimited-slider="ballCount"');
    // A hand-written track too, and its end label becomes a comfort mark.
    const track = intl(createElement(SliderTrack, { settingKey: "recordingDuration", label: "Duration", value: 30, range: RANGES.recordingDuration, onChange: () => {} }));
    expect(track).toContain('data-unlimited-slider="recordingDuration"');
    const ends = intl(createElement(TrackEnds, { settingKey: "recordingDuration", range: RANGES.recordingDuration, min: "10s", max: "120s", tip: "tip" }));
    expect(ends).toContain('data-comfort-mark="recordingDuration"');
    expect(intl(createElement(TrackEnds, { settingKey: "recordingDuration", range: RANGES.recordingDuration, min: "10s", max: "120s", tip: "tip" }), false)).not.toContain("data-comfort-mark");
    // A count whose ceiling is its slider's end has no wide part (Territory's teams), nor a clip count at its ceiling.
    expect(intl(slider("tyTeams", 2, RANGES.tyTeams))).not.toContain("data-unlimited-slider");
    expect(intl(createElement(SliderTrack, { settingKey: "batchCount", label: "Clips", value: 5, range: { min: 1, max: 50, step: 1 }, onChange: () => {}, top: 50 }))).not.toContain("data-unlimited-slider");
  });

  it("continues a log track past its comfort range with the switch on (every decade the same length)", () => {
    const wide = intl(slider("dpSpreadDeg", 0.001, RANGES.dpSpreadDeg, { log: SPREAD_LOG_TRACK }));
    const narrow = intl(slider("dpSpreadDeg", 0.001, RANGES.dpSpreadDeg, { log: SPREAD_LOG_TRACK }), false);
    const end = (html: string) => Number(/data-log-track="(\d+)"/.exec(html)?.[1]);
    expect(end(wide)).toBeGreaterThan(end(narrow));
    // (the comfort part keeps its positions: a thousandth sits where it always did)
    expect(/value="(\d+)"[^>]*data-log-track/.exec(wide)?.[1]).toBe(/value="(\d+)"[^>]*data-log-track/.exec(narrow)?.[1]);
  });
});

describe("Wide sliders: the track's ends and its input", () => {
  it("ends an allocating count at its memory-safety ceiling, a scalar at 1T, and never rounds past the top", () => {
    expect(UNLIMITED_SLIDER_CEILING).toBe(1e12);
    expect(sliderCeiling("ballSpeed", RANGES.ballSpeed)).toBe(1e12);
    expect(sliderCeiling("wallCount", RANGES.wallCount)).toBe(MEMORY_CEILINGS.wallCount);
    expect(sliderCeiling("ballCount", RANGES.ballCount)).toBe(MEMORY_CEILINGS.ballCount);
    expect(sliderValue("wallCount", SLIDER_SPAN, RANGES.wallCount)).toBe(MEMORY_CEILINGS.wallCount);
    expect(sliderValue("wtRidges", SLIDER_SPAN, RANGES.wtRidges)).toBeLessThanOrEqual(MEMORY_CEILINGS.wtRidges); // (4,096 is not rounded to 4,100)
    expect(hasWideTrack("tyTeams", RANGES.tyTeams)).toBe(false);
    expect(hasWideTrack("botCount", { min: 1, max: 20, step: 1 }, 50)).toBe(true);
    expect(sliderValue("botCount", SLIDER_SPAN, { min: 1, max: 20, step: 1 }, 50)).toBe(50);
  });

  it("holds the setting's own value inside the comfort range and an encoded position past it, both ways", () => {
    const r = RANGES.ballSpeed;
    for (const v of [r.min, 400, r.max]) {
      expect(wideInputValue("ballSpeed", v, r)).toBe(v);
      expect(wideTrackValue("ballSpeed", v, r)).toBe(v);
    }
    expect(wideInputValue("ballSpeed", 1e12, r)).toBeCloseTo(r.max + (r.max - r.min), 9);
    for (const v of [5_000, 3e6, 7e9]) {
      const back = wideTrackValue("ballSpeed", wideInputValue("ballSpeed", v, r), r);
      expect(Math.abs(back - v) / v).toBeLessThan(0.06);
    }
    // The thumb sits where sliderPosition() puts it, and a value below the track pins at its start.
    const at = wideInputValue("ballSpeed", 3e6, r);
    expect(LINEAR_SPAN + ((SLIDER_SPAN - LINEAR_SPAN) * (at - r.max)) / (r.max - r.min)).toBeCloseTo(sliderPosition("ballSpeed", 3e6, r), 9);
    expect(wideInputValue("rotationSpeed", 0, RANGES.rotationSpeed)).toBe(RANGES.rotationSpeed.min);
    expect(wideTrackValue("ballSpeed", Number.NaN, r)).toBe(r.min);
  });

  it("goes on linearly past a comfort range that ends at or below 0 (a clip's gain up to 0 dB), both ways (--- unlimited-sizes ---)", () => {
    const gain = { min: -30, max: 0, step: 0.5 };
    const top = 770;
    for (const v of [0.5, 3, 100, 700]) {
      const pos = sliderPosition("loopClipGain:bed", v, gain, top);
      expect([v, Number.isFinite(pos), pos > LINEAR_SPAN, pos <= SLIDER_SPAN]).toEqual([v, true, true, true]);
      expect(pos).toBeCloseTo(LINEAR_SPAN + ((SLIDER_SPAN - LINEAR_SPAN) * v) / top, 9);
      const input = wideInputValue("loopClipGain:bed", v, gain, top);
      expect(Number.isFinite(input)).toBe(true);
      expect(Math.abs(wideTrackValue("loopClipGain:bed", input, gain, top) - v)).toBeLessThan(Math.max(0.01, v * 0.01));
    }
    expect(sliderPosition("loopClipGain:bed", top, gain, top)).toBe(SLIDER_SPAN);
  });
});

describe("Wide sliders: the keyboard on the wide track (--- unlimited-sizes ---)", () => {
  const ranges = RANGES as unknown as Record<string, { min: number; max: number; step: number } | undefined>;
  const wideKeys = unlimitedSettingKeys().filter((key) => {
    const r = ranges[key];
    return !!r && !isBoundedKey(key) && hasWideTrack(key, r);
  });
  const defaults = { ...defaultSettings("classic"), ...defaultSettings("paddle"), ...defaultSettings("collide") } as unknown as Record<string, unknown>;

  it("moves on every arrow press of every wide track: a step inside the comfort range, a log notch past it", () => {
    // step="any" made a native press move 1/100 of the input, which snapped back to the step: 14 of Classic's 32 tracks never moved
    expect(wideKeys.length).toBeGreaterThan(40);
    for (const key of ["ballCount", "wallCount", "wallThickness", "gapSize", "wallBounciness", "respawnEvery", "spinStrength", "cameraZoom", "fullBallLimit", "pdSkill", "pdMisses", "cpSizeSpread", "cpGravity"]) {
      expect(wideKeys, key).toContain(key);
    }
    for (const key of wideKeys) {
      const r = ranges[key]!;
      const top = sliderValue(key, SLIDER_SPAN, r);
      const own = typeof defaults[key] === "number" && Number.isFinite(defaults[key]) ? (defaults[key] as number) : r.min;
      for (const v of [own, r.min, r.max, (r.min + r.max) / 2]) {
        const right = wideTrackKeyValue(key, v, r, "ArrowRight")!;
        const left = wideTrackKeyValue(key, v, r, "ArrowLeft")!;
        if (v < top) expect(right, `${key} ${v} →`).toBeGreaterThan(v);
        if (v > r.min) expect(left, `${key} ${v} ←`).toBeLessThan(v);
        expect(wideTrackKeyValue(key, v, r, "ArrowUp"), key).toBe(right);
        expect(wideTrackKeyValue(key, v, r, "ArrowDown"), key).toBe(left);
        expect(wideTrackKeyValue(key, v, r, "PageUp")!, key).toBeGreaterThanOrEqual(right);
        expect(wideTrackKeyValue(key, v, r, "PageDown")!, key).toBeLessThanOrEqual(left);
        // inside the comfort range a press is one step, as on the plain track
        if (v >= r.min && v < r.max && Math.abs((v - r.min) / r.step - Math.round((v - r.min) / r.step)) < 1e-9) {
          if (v + r.step <= r.max + 1e-9) expect(right, `${key} ${v} → one step`).toBeCloseTo(v + r.step, 6);
          else expect(right, `${key} ${v} → on past an end off the grid`).toBeGreaterThan(r.max);
        }
      }
      // from the range's end a press up always leaves it, and a press down from there comes back into the range
      const past = wideTrackKeyValue(key, r.max, r, "ArrowRight")!;
      expect(past, `${key} past ${r.max}`).toBeGreaterThan(r.max);
      expect(wideTrackKeyValue(key, past, r, "ArrowLeft"), key).toBeLessThan(past);
      expect(wideTrackKeyValue(key, wideTrackKeyValue(key, past, r, "ArrowLeft")!, r, "ArrowLeft")!, key).toBeLessThanOrEqual(r.max);
      // the ends
      expect(wideTrackKeyValue(key, r.max * 3, r, "Home"), key).toBe(r.min);
      expect(wideTrackKeyValue(key, r.min, r, "End"), key).toBe(top);
      expect(wideTrackKeyValue(key, top, r, "ArrowRight"), key).toBe(top);
    }
  });

  it("walks the whole log track in notches, never rounds back, and leaves a value past either end of the track alone", () => {
    const r = RANGES.ballCount;
    let v: number = r.max;
    let presses = 0;
    while (v < sliderValue("ballCount", SLIDER_SPAN, r) && presses < 1000) {
      const next = wideTrackKeyValue("ballCount", v, r, "ArrowRight")!;
      expect(next).toBeGreaterThan(v);
      v = next;
      presses++;
    }
    expect(presses).toBeGreaterThan(10);
    expect(presses).toBeLessThanOrEqual((SLIDER_SPAN - LINEAR_SPAN) / WIDE_KEY_NOTCH);
    expect(v).toBe(MEMORY_CEILINGS.ballCount);
    // a value typed past the track's top or below the slider's start (a meaningful floor) stays on a press the wrong way
    expect(wideTrackKeyValue("ballSpeed", 5e12, RANGES.ballSpeed, "ArrowRight")).toBe(5e12);
    expect(wideTrackKeyValue("ballSpeed", 5e12, RANGES.ballSpeed, "ArrowLeft")!).toBeLessThan(5e12);
    expect(wideTrackKeyValue("rotationSpeed", 0, RANGES.rotationSpeed, "ArrowLeft")).toBe(0);
    expect(wideTrackKeyValue("rotationSpeed", 0, RANGES.rotationSpeed, "ArrowRight")).toBe(RANGES.rotationSpeed.min);
    // a value off the grid goes to the next grid point that way
    expect(wideTrackKeyValue("ballSpeed", 403, { min: 100, max: 1000, step: 50 }, "ArrowRight")).toBe(450);
    expect(wideTrackKeyValue("ballSpeed", 403, { min: 100, max: 1000, step: 50 }, "ArrowLeft")).toBe(400);
    expect(wideTrackKeyValue("ballCount", 4, r, "Tab")).toBeNull();
    // a track with its own top (the bots of a batch: 1–20, then up to 50)
    const bots = { min: 1, max: 20, step: 1 };
    expect(wideTrackKeyValue("botCount", 3, bots, "ArrowRight", 50)).toBe(4);
    expect(wideTrackKeyValue("botCount", 20, bots, "ArrowRight", 50)!).toBeGreaterThan(20);
    expect(wideTrackKeyValue("botCount", 50, bots, "ArrowRight", 50)).toBe(50);
    expect(wideTrackKeyValue("botCount", 3, bots, "End", 50)).toBe(50);
  });

  it("takes the keys on the track itself: the press is the track's, not the browser's", () => {
    const changes: number[] = [];
    const track = WideTrack({ settingKey: "wallCount", value: 7, range: RANGES.wallCount, onChange: (v) => changes.push(v) }) as React.ReactElement<{ onKeyDown: (e: unknown) => void; step: string }>;
    expect(track.props.step).toBe("any");
    let prevented = 0;
    const press = (key: string, mods: Record<string, boolean> = {}) => track.props.onKeyDown({ key, altKey: false, ctrlKey: false, metaKey: false, ...mods, preventDefault: () => prevented++ });
    press("ArrowRight");
    press("ArrowLeft");
    press("ArrowRight", { ctrlKey: true }); // (a browser shortcut stays the browser's)
    press("Tab");
    expect(changes).toEqual([8, 6]);
    expect(prevented).toBe(2);
  });
});

// --- wide-tap --- (round four S4.3, the owner's D9) a finger's or a pen's tap far along a wide track stops at the comfort range's
// end (Ball Speed 400 jumped to 930,000,000 on a phone); a mouse click, a drag, a key and a typed number go past as before
describe("Wide sliders: a finger's tap stops at the comfort range's end (--- wide-tap ---)", () => {
  const r: { min: number; max: number; step: number } = RANGES.ballSpeed;
  /** The value the wide track's input reads at `share` of its length (what a tap there sets before the tap rule). */
  const at = (key: string, share: number, range = r) => wideTrackValue(key, range.min + share * 2 * (range.max - range.min), range);

  it("stops a tap at 80% of the Ball Speed track at the comfort range's end, and every wide track's alike", () => {
    expect(at("ballSpeed", 0.8)).toBeGreaterThan(1e6); // (what the tap set before)
    expect(wideTapValue("ballSpeed", 400, at("ballSpeed", 0.8), r)).toBe(r.max);
    expect(wideTapValue("ballSpeed", 400, at("ballSpeed", 0.999), r)).toBe(r.max);
    expect(sliderValue("ballSpeed", LINEAR_SPAN, r)).toBe(r.max);
    const ranges = RANGES as unknown as Record<string, { min: number; max: number; step: number } | undefined>;
    const defaults = defaultSettings("classic") as unknown as Record<string, unknown>;
    let seen = 0;
    for (const key of unlimitedSettingKeys()) {
      const range = ranges[key];
      if (!range || isBoundedKey(key) || !hasWideTrack(key, range)) continue;
      const own = typeof defaults[key] === "number" && Number.isFinite(defaults[key]) && (defaults[key] as number) <= range.max ? (defaults[key] as number) : range.min;
      expect([key, wideTapValue(key, own, at(key, 0.8, range), range)]).toEqual([key, range.max]);
      seen++;
    }
    expect(seen).toBeGreaterThan(40);
  });

  it("leaves a tap inside the comfort range, and any tap from a value already past it, as it is", () => {
    expect(wideTapValue("ballSpeed", 400, 600, r)).toBe(600);
    expect(wideTapValue("ballSpeed", 400, at("ballSpeed", 0.3), r)).toBe(at("ballSpeed", 0.3));
    expect(wideTapValue("ballSpeed", 400, r.max, r)).toBe(r.max);
    const past = 80_000;
    expect(wideTapValue("ballSpeed", past, at("ballSpeed", 0.8), r)).toBe(at("ballSpeed", 0.8));
    expect(wideTapValue("ballSpeed", past, at("ballSpeed", 0.95), r)).toBe(at("ballSpeed", 0.95));
    expect(wideTapValue("ballSpeed", past, 300, r)).toBe(300);
    // (a track with its own top: the bots of a batch, 1-20 then up to 50)
    const bots = { min: 1, max: 20, step: 1 };
    expect(wideTapValue("botCount", 5, 40, bots, 50)).toBe(20);
    expect(wideTapValue("botCount", 30, 40, bots, 50)).toBe(40);
  });

  it("follows a finger or a pen, not a mouse, and calls a press that moved past the slop a drag, which goes past", () => {
    expect(startWideTap("mouse", 10, 10, 400)).toBeNull();
    expect(startWideTap("", 10, 10, 400)).toBeNull();
    const pen = startWideTap("pen", 10, 10, 400);
    expect(pen).toEqual({ x: 10, y: 10, before: 400, dragged: false });
    const tap = startWideTap("touch", 100, 50, 400)!;
    const still = moveWideTap(tap, 100 + WIDE_TAP_SLOP_PX, 50);
    expect(still).toBe(tap); // (within the slop: still a tap)
    expect(moveWideTap(tap, 103, 54)!.dragged).toBe(false);
    const drag = moveWideTap(tap, 100 + WIDE_TAP_SLOP_PX + 1, 50)!;
    expect(drag.dragged).toBe(true);
    expect(moveWideTap(drag, 100, 50)).toBe(drag); // (a drag stays a drag)
    expect(moveWideTap(null, 0, 0)).toBeNull();
    const far = at("ballSpeed", 0.9);
    expect(wideTrackTapValue(tap, "ballSpeed", far, r)).toBe(r.max);
    expect(wideTrackTapValue(pen, "ballSpeed", far, r)).toBe(r.max);
    expect(wideTrackTapValue(drag, "ballSpeed", far, r)).toBe(far);
    expect(wideTrackTapValue(null, "ballSpeed", far, r)).toBe(far); // (a mouse, a key)
  });

  it("keeps a typed 1e6: the number field's value and a link carry it exactly, and no tap rule reads it", () => {
    expect(wideTrackTapValue(null, "ballSpeed", 1e6, r)).toBe(1e6);
    expect(wideTapValue("ballSpeed", 1e6, at("ballSpeed", 0.2), r)).toBe(at("ballSpeed", 0.2)); // (from 1e6 a tap moves anywhere)
    const typed = { ...defaultSettings("classic"), ballSpeed: 1e6 } as SimulatorSettings;
    expect(settingsFromSearchParams(settingsToSearchParams(typed)).ballSpeed).toBe(1e6);
    // (the tap rule is the wide track's alone: the number field and the panel's other controls never call it)
    const src = (file: string) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    expect(src("src/components/simulator/NumberField.tsx")).not.toMatch(/wideTap|WideTap/);
    expect(src("src/components/simulator/unlimitedSlider.tsx").match(/wideTrackTapValue\(/g) ?? []).toHaveLength(1);
  });

  it("is the track's: a finger's tap at 80% sets the comfort end on its input and on the change after the lift, a mouse's click and a drag go past", () => {
    const changes: number[] = [];
    const track = WideTrack({ settingKey: "ballSpeed", value: 400, range: r, onChange: (v) => changes.push(v) }) as React.ReactElement<Record<string, (e: unknown) => void>>;
    const input = {}; // (the input element: the press is kept beside it)
    const encoded = String(r.min + 0.8 * 2 * (r.max - r.min));
    const change = (type: string) => track.props.onChange({ target: { value: encoded }, currentTarget: input, nativeEvent: { type } });
    const press = (pointerType: string, x = 300) => track.props.onPointerDown({ pointerType, clientX: x, clientY: 600, currentTarget: input });
    press("touch");
    change("input");
    change("change"); // (the change event after the lift reads the press too, then forgets it)
    change("input");
    expect(changes).toEqual([r.max, r.max, at("ballSpeed", 0.8)]);
    changes.length = 0;
    press("mouse");
    change("input");
    press("touch");
    track.props.onPointerMove({ clientX: 300 + WIDE_TAP_SLOP_PX + 4, clientY: 600, currentTarget: input });
    change("input");
    press("pen");
    track.props.onKeyDown({ key: "Shift", altKey: false, ctrlKey: false, metaKey: false, currentTarget: input, preventDefault: () => undefined });
    change("input"); // (a key press forgets the pen's press)
    press("touch");
    track.props.onPointerCancel({ currentTarget: input });
    change("input"); // (the browser took the touch)
    expect(changes).toEqual([at("ballSpeed", 0.8), at("ballSpeed", 0.8), at("ballSpeed", 0.8), at("ballSpeed", 0.8)]);
  });
});

describe("Meaningful floors: a value below a slider's start, from where it still means something", () => {
  it("keeps a still ring, one target, a 3 s clip and a factor-0 slow motion through links, presets and the number field", () => {
    const link = settingsFromSearchParams(new URLSearchParams("mode=classic&rs=0&tc=1&msc=1&gr=1&gap=0.05&dur=3&slowf=0&slowms=50"));
    expect([link.rotationSpeed, link.targetCount, link.multiplySpawnCount, link.growRate, link.gapSize, link.recordingDuration, link.slowMoFactor, link.slowMoMs]).toEqual([0, 1, 1, 1, 0.05, 3, 0, 50]);
    const back = settingsFromSearchParams(settingsToSearchParams(link));
    expect([back.rotationSpeed, back.targetCount, back.recordingDuration, back.slowMoFactor, back.slowMoMs]).toEqual([0, 1, 3, 0, 50]);
    const preset = presetToSettings({ mode: "classic", rotationSpeed: 0, targetCount: 1, recordingDuration: 3, slowMoFactor: 0 });
    expect([preset.rotationSpeed, preset.targetCount, preset.recordingDuration, preset.slowMoFactor]).toEqual([0, 1, 3, 0]);
    // Below the floor (or at a "more than" floor) the value is as invalid as ever: lifted onto the slider's start.
    const bad = settingsFromSearchParams(new URLSearchParams("mode=classic&rs=-1&gap=0&tc=0&dur=0"));
    expect([bad.rotationSpeed, bad.gapSize, bad.targetCount, bad.recordingDuration]).toEqual([RANGES.rotationSpeed.min, RANGES.gapSize.min, RANGES.targetCount.min, defaultSettings("classic").recordingDuration]);
    // The defaults are unchanged and no default run moves.
    expect(physicsConfigOfSettings(defaultSettings("classic"))).toEqual(physicsConfigOfSettings(presetToSettings(defaultSettings("classic"))));
  });

  it("is the number field's minimum (≥ or >) and the parsers' bound, and every floor lies below its slider's start", () => {
    for (const [key, floor] of Object.entries(MEANINGFUL_FLOORS)) {
      const range = (RANGES as unknown as Record<string, { min: number; max: number; step: number }>)[key];
      expect(range, key).toBeDefined();
      expect(floor.min, key).toBeLessThan(range.min);
      expect(floorOf(key, range)).toEqual({ min: floor.min, above: floor.above === true });
    }
    expect(rulesForRange(RANGES.rotationSpeed, "rotationSpeed")).toEqual({ min: 0, integer: false });
    expect(rulesForRange(RANGES.gapSize, "gapSize")).toEqual({ min: 0, above: true, integer: false });
    expect(rulesForRange(RANGES.ballSpeed, "ballSpeed")).toEqual({ min: RANGES.ballSpeed.min, integer: false });
    expect(rulesForRange(RANGES.windX, "windX").min).toBeUndefined();
    expect(checkNumber(0, { min: 0, above: true })).toEqual({ ok: false, reason: "notAbove", min: 0 });
    expect(checkNumber(-1, { min: 0, above: true })).toEqual({ ok: false, reason: "notAbove", min: 0 });
    expect(checkNumber(0.001, { min: 0, above: true })).toEqual({ ok: true, value: 0.001 });
    expect(stepNumber(1, -1, RANGES.recordingDuration, { min: 0, above: true })).toBe(1); // (a step onto a "more than" floor is not taken)
    expect(stepNumber(5, -1, RANGES.recordingDuration, { min: 0, above: true })).toBe(4);
    expect(parseUnlimitedValue("gapSize", 0, RANGES.gapSize)).toBeNull();
    expect(parseUnlimitedValue("gapSize", 0.01, RANGES.gapSize)).toBe(0.01);
    expect(meetsFloor("targetCount", 1, RANGES.targetCount)).toBe(true);
    expect(uncapped(0, RANGES.rotationSpeed, 1, "rotationSpeed")).toBe(0);
    expect(uncapped(0, RANGES.rotationSpeed, 1)).toBe(RANGES.rotationSpeed.min); // (without its key: the slider's start, as before)
  });
});

describe("Camera floors: the near miss's factor down to 0, its lag bounded", () => {
  it("freezes a window at a factor of 0 and keeps a dip's own floor", () => {
    const slow = new SlowMotion();
    expect(slow.trigger(700)).toBe(true);
    slow.advance(300, 700);
    expect(slow.timeScale(700, 0)).toBe(0); // (past its ease-in a window at a factor of 0 holds the run still: no 0.05 floor)
    expect(resolveCameraSettings({ slowMoFactor: 0 }).slowMoFactor).toBe(0);
    expect(slowMoTimeScale(400, 700, 0, undefined, 0)).toBe(0);
    expect(slowMoTimeScale(400, 700, 0)).toBeCloseTo(DIP_FACTOR_FLOOR, 12);
    expect(slowMoTimeScale(400, 700, 0.001, undefined, 0)).toBeCloseTo(0.001, 12);
  });

  it("bounds the clip's lag and the export's stretch by the actual factor, exactly as before from the slider's minimum up", () => {
    const min = CAMERA_RANGES.slowMoFactor.min;
    for (const clip of [10_000, 30_000, 120_000]) {
      expect(maxSlowLagMs(clip)).toBe(clip * (1 / min - 1));
      for (const f of [min, 0.4, 0.8, 3]) {
        expect(maxSlowLagMs(clip, f)).toBe(maxSlowLagMs(clip));
        expect(slowMoStretchOf(f, clip)).toBe(1 / Math.max(min, f));
      }
      expect(maxSlowLagMs(clip, 0.1)).toBe(clip * 9);
      expect(maxSlowLagMs(clip, 0)).toBe(SLOW_LAG_CEILING_MS);
      expect(Number.isFinite(slowMoStretchOf(0, clip))).toBe(true);
      expect(slowMoStretchOf(0.1, clip)).toBeCloseTo(10, 9);
    }
    expect(SLOW_LAG_CEILING_MS).toBe(3_600_000);
  });
});

// --- review fix (unlimited-sizes) --- every section's sliders, rendered: a Slider handed an inline range without its setting's
// name drew the comfort track and no memory-safety note (Land Claim's Teams stopped at 12, a typed 5,000 said nothing)
describe("Wide sliders in every section of the panel", () => {
  const SECTIONS_DIR = path.join(__dirname, "..", "src", "components", "simulator", "sections");
  const loaders: Record<string, () => Promise<{ default?: unknown }>> = Object.fromEntries(
    fs
      .readdirSync(SECTIONS_DIR)
      .filter((file) => file.endsWith(".tsx"))
      .sort()
      .map((file) => [file, () => import(/* @vite-ignore */ path.join(SECTIONS_DIR, file)) as Promise<{ default?: unknown }>]),
  );
  /** The sections that take more than the panel's settings: each one's own panel props, built here as the page has them at rest. */
  const EXTRA: Record<string, Record<string, unknown>> = {
    "PicturePaintSection.tsx": { showAdvanced: true, picture: null, onUpload: () => {}, onRemove: () => {}, beat: { bpm: null, analyzing: false, hasSong: false, source: null } },
  };
  /** Every rendered Slider (`data-uncap-slider`) of a setting with room past its comfort range draws the wide track or its log track. */
  const narrowSliders = (html: string): string[] => {
    const keys = new Set(unlimitedSettingKeys());
    const out: string[] = [];
    for (const block of html.split('data-uncap-slider="').slice(1)) {
      const key = block.slice(0, block.indexOf('"'));
      const range = (RANGES as unknown as Record<string, { min: number; max: number; step: number } | undefined>)[key];
      if (!keys.has(key) || !range || isBoundedKey(key) || !hasWideTrack(key, range)) continue; // (not a setting – a Blueprint slider –, or no room past its end)
      const own = block.slice(0, block.indexOf("data-uncap-slider=") >= 0 ? block.indexOf("data-uncap-slider=") : undefined);
      if (!own.includes(`data-unlimited-slider="${key}"`) && !own.includes("data-log-track=")) out.push(key);
    }
    return out;
  };

  it("draws the wide track on every slider of every section, for every mode's defaults and the other layouts", { timeout: 180_000 }, async () => {
    const render = (component: unknown, file: string, s: SimulatorSettings, search = "") => intl(createElement(component as React.FC<Record<string, unknown>>, { t, search, matches: () => true, settings: s, update: () => {}, ...(EXTRA[file] ?? {}) }));
    const unrendered = new Set<string>();
    const misses = new Set<string>();
    let rendered = 0;
    for (const [rel, load] of Object.entries(loaders)) {
      const file = path.basename(rel);
      let mod: { default?: unknown };
      try {
        mod = await load();
      } catch {
        unrendered.add(file); // (a section that imports the page's navigation: next/navigation is not there in Node)
        continue;
      }
      if (typeof mod.default !== "function") continue;
      const variants: SimulatorSettings[] = [...MODE_IDS.map((mode) => defaultSettings(mode)), { ...defaultSettings("landClaim"), lcLayout: "pyramid" }, { ...defaultSettings("collide"), cpRing: true }, { ...defaultSettings("doublePendulum"), dpFan: true }];
      for (const [i, s] of variants.entries()) {
        let html: string;
        try {
          html = render(mod.default, file, s, i >= MODE_IDS.length ? "a" : ""); // (the layouts with a search too: it shows what a setting hides)
        } catch {
          unrendered.add(file);
          break;
        }
        rendered++;
        for (const key of narrowSliders(html)) misses.add(`${file} ${key} (${s.mode})`);
      }
    }
    expect([...misses]).toEqual([]);
    expect(rendered).toBeGreaterThan(60 * MODE_IDS.length);
    // the sections left out need the page's own panel (a batch, the bot, a project, the loop clips, a video) or its navigation:
    // their sliders are the setting's own range, which names it (RANGES.<key>), and their hand-written tracks name it (SliderTrack)
    for (const file of unrendered) {
      const text = fs.readFileSync(path.join(SECTIONS_DIR, file), "utf8");
      for (const m of text.matchAll(/<Slider\b[^>]*?\brange=\{([^}]*)\}/g)) expect([file, /^RANGES\.\w+$/.test(m[1].trim()) || /settingKey=/.test(m[0])]).toEqual([file, true]);
    }
  });

  it("widens Land Claim's Teams by name in both layouts, and says a count past its memory-safety ceiling", async () => {
    const { default: LandClaimSection } = await import("@/components/simulator/sections/LandClaimSection");
    const props = (s: SimulatorSettings) => ({ t, search: "", matches: () => true, settings: s, update: () => {} });
    for (const lcLayout of ["wall", "pyramid"] as const) {
      const s = { ...defaultSettings("landClaim"), lcLayout };
      expect([lcLayout, intl(createElement(LandClaimSection, props(s)))]).toEqual([lcLayout, expect.stringContaining('data-unlimited-slider="lcTeams"')]);
      const far = intl(createElement(LandClaimSection, props({ ...s, lcTeams: 5000 })));
      expect([lcLayout, far]).toEqual([lcLayout, expect.stringContaining(`Memory-safety ceiling: the run builds at most ${formatCompact(MEMORY_CEILINGS.lcTeams)}`)]);
    }
    expect(intl(createElement(LandClaimSection, props(defaultSettings("landClaim"))), false)).not.toContain('data-unlimited-slider="lcTeams"'); // (the comfort track with the switch off)
  });

  // --- unlimited-sizes --- the Double Pendulum's Arms: the Double and Triple picks, and a track and a number field for 4 arms or more
  it("sets any number of Double Pendulum arms in the panel, keeps the Double and Triple picks, and says a chain past its memory-safety ceiling", async () => {
    const { default: DoublePendulumSection } = await import("@/components/simulator/sections/DoublePendulumSection");
    const props = (s: SimulatorSettings) => ({ t, search: "", matches: () => true, settings: s, update: () => {} });
    const link = (dpsg: number) => settingsFromSearchParams(new URLSearchParams(`mode=doublePendulum&dpsg=${dpsg}`));
    const arms = (html: string) => html.slice(html.indexOf('role="group" aria-label="Arms"'), html.indexOf("</div>", html.indexOf('role="group" aria-label="Arms"')));
    const pressed = (html: string) => [...arms(html).matchAll(/aria-pressed="(true|false)"[^>]*>([^<]+)</g)].map((m) => `${m[2]}:${m[1]}`);
    const field = (html: string) => /<input[^>]*data-number-field="dpSegments"[^>]*>/.exec(html)?.[0].match(/\svalue="([^"]*)"/)?.[1];
    const eight = intl(createElement(DoublePendulumSection, props(link(8))));
    expect(link(8).dpSegments).toBe(8);
    expect(eight).toContain('data-unlimited-slider="dpSegments"');
    expect(field(eight)).toBe("8");
    expect(pressed(eight)).toEqual(["Double:false", "Triple:false"]);
    expect(eight).toContain(`Type up to ${MEMORY_CEILINGS.dpSegments} arms in the field`);
    expect(eight).not.toContain("Memory-safety ceiling");
    expect(pressed(intl(createElement(DoublePendulumSection, props(link(3)))))).toEqual(["Double:false", "Triple:true"]);
    expect(pressed(intl(createElement(DoublePendulumSection, props(defaultSettings("doublePendulum")))))).toEqual(["Double:true", "Triple:false"]);
    const far = intl(createElement(DoublePendulumSection, props(link(100))));
    expect(link(100).dpSegments).toBe(100); // (the link keeps the number)
    expect(far).toContain(`Memory-safety ceiling: the run builds at most ${formatCompact(MEMORY_CEILINGS.dpSegments)}`);
    const off = intl(createElement(DoublePendulumSection, props(link(8))), false);
    expect(off).not.toContain('data-unlimited-slider="dpSegments"'); // (the comfort track with the switch off, pinned at its end)
    expect(off).toMatch(/<input[^>]*type="range"[^>]*min="2"[^>]*max="3"[^>]*aria-label="Arms"/);
    expect(field(off)).toBe("8");
  });

  // --- unlimited-sizes --- (review fix) the pendulums and their arms together stop at the chains' ceilings (chainCountCeiling():
  // 4 pendulums of 64 arms, 10 of 40): the panel says how many a run builds, as ARENA FULL does on the canvas
  it("says the Double Pendulum's pendulums a run builds when they and their arms pass the chains' ceilings, and nothing while all swing", async () => {
    const { default: DoublePendulumSection } = await import("@/components/simulator/sections/DoublePendulumSection");
    const props = (s: SimulatorSettings) => ({ t, search: "", matches: () => true, settings: s, update: () => {} });
    const link = (query: string) => settingsFromSearchParams(new URLSearchParams(`mode=doublePendulum&${query}`));
    /** The panel's warn lines (the arms' and the pendulums' notes), in order. */
    const notes = (s: SimulatorSettings) => [...intl(createElement(DoublePendulumSection, props(s))).matchAll(/<p class="text-xs text-warn">([^<]*)<\/p>/g)].map((m) => m[1]);
    const builds = (n: string) => `Memory-safety ceiling: the run builds at most ${n} of these (ARENA FULL); the link keeps your number.`;
    expect([chainCountCeiling(64), chainCountCeiling(40), chainCountCeiling(2)]).toEqual([4, 10, 1024]);
    for (const [query, want] of [
      ["dpsg=64&dpn=5", [builds("4")]],
      ["dpsg=40&dpn=11", [builds("10")]],
      ["dpsg=2&dpn=1025", [builds("1,024")]],
      ["dpsg=2&dpn=6000", [builds("1,024")]], // (one note, the chains' 1,024: never the pendulums' own 5,000 as well)
      ["dpsg=100&dpn=5", [builds(formatCompact(MEMORY_CEILINGS.dpSegments)), builds("4")]],
      ["dpsg=64&dpn=4", []],
      ["dpsg=40&dpn=10", []],
      ["dpsg=2&dpn=4", []],
    ] as const) {
      const s = link(query);
      expect([query, notes(s)]).toEqual([query, want]);
      // (the note and the canvas's ARENA FULL agree, and the number is the one the run builds)
      expect([query, pastAnyMemoryCeiling(s)]).toEqual([query, want.length > 0]);
      if (want.length) expect(want.at(-1)).toBe(builds(new Intl.NumberFormat("en").format(resolveDoublePendulumSettings({ count: s.dpCount, segments: s.dpSegments }).count)));
    }
    // sparring always swings two: nothing is cut, nothing said
    expect(notes({ ...link("dpsg=64&dpn=5"), dpSpar: true })).toEqual([]);
  });

  // --- uncap-all --- (review fix) a number its mode's own code holds at a top (Beat Drop flies an obstruction in one beat early at
  // most, Bullseye's Chaos stops at the full field): the link keeps the typed number, and the panel says what the run plays, in
  // the slider's unit, in the note and the number field's tip. They read "runs as typed" while the run played the top.
  it("says Beat Drop's Fly-in Time past one beat and Bullseye's Chaos past the full field play their top, in the slider's unit", async () => {
    const { default: BeatDropSection } = await import("@/components/simulator/sections/BeatDropSection");
    const { default: BullseyeSection } = await import("@/components/simulator/sections/BullseyeSection");
    const props = (s: SimulatorSettings) => ({ t, search: "", matches: () => true, settings: s, update: () => {} });
    const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const note = (html: string, key: string) => new RegExp(`data-uncap-plays="${key}">([^<]*)<`).exec(text(html))?.[1] ?? null;
    const fieldTip = (html: string, key: string) => new RegExp(`<input[^>]*data-number-field="${key}"[^>]*>`).exec(text(html))?.[0].match(/\stitle="([^"]*)"/)?.[1] ?? null;
    const plays = (value: string) => en.Uncap.playsAs.replace("{value}", value);
    const cases = [
      { mode: "beatDrop", key: "bdAnticipation", url: "bda", section: BeatDropSection, past: 3, top: plays("1.00 beats"), inside: 0.85 },
      { mode: "bullseye", key: "byChaos", url: "byc", section: BullseyeSection, past: 3, top: plays("100%"), inside: 0.85 },
    ] as const;
    for (const c of cases) {
      const s = settingsFromSearchParams(new URLSearchParams(`mode=${c.mode}&${c.url}=${c.past}`));
      expect([c.key, s[c.key]]).toEqual([c.key, c.past]); // (the link keeps the number)
      for (const wide of [true, false]) {
        const html = intl(createElement(c.section as unknown as React.FC<ReturnType<typeof props>>, props(s)), wide);
        expect([c.key, wide, note(html, c.key), fieldTip(html, c.key)]).toEqual([c.key, wide, c.top, c.top]);
        expect([c.key, wide, text(html).includes("runs as typed")]).toEqual([c.key, wide, false]);
      }
      const inside = intl(createElement(c.section as unknown as React.FC<ReturnType<typeof props>>, props({ ...s, [c.key]: c.inside })));
      expect([c.key, note(inside, c.key)]).toEqual([c.key, null]); // (a value the run plays as it is: nothing said)
    }
    // ...and the tops are what the code plays: a Fly-in Time of 3 beats plans as 1, a Chaos of 3 lays out the full field
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const plan = (anticipation: number) => {
      seed = 7;
      return [...planBeatDrop({ beats: Array.from({ length: 12 }, (_, i) => 1 + i * 0.5), period: 0.5, kinds: ["plank"], drift: 0.5, scroll: "endless", bounceHeight: 0.24, anticipation, random }).arriveStart];
    };
    expect([plannedAnticipation(3), MAX_ANTICIPATION_BEATS]).toEqual([1, 1]);
    expect(plan(3)).toEqual(plan(plannedAnticipation(3)));
    const layout = (chaos: number) => JSON.stringify(buildBullseyeLayout(1080, 1920, 12, chaos, 7));
    expect([fieldChaos(3), FULL_FIELD_CHAOS]).toEqual([1, 1]);
    expect(layout(3)).toBe(layout(fieldChaos(3)));
    expect(layout(0.95)).not.toBe(layout(fieldChaos(3)));
  });

  // --- uncap-all --- (review fix) Paddle Keep-Up's Skill stops at a perfect controller (100%: it never misses), so a higher
  // Skill plays as 100%: the link keeps the typed number, and the note and the number field's tip say so, in en, pl and es. At
  // pdsk=3 they read "runs as typed" while the controller played 100%.
  it("says Paddle Keep-Up's Skill past 100% plays 100%, in en, pl and es, and the run plays it as 100%", async () => {
    const { PaddleSection } = await import("@/components/simulator/sections/JdmRhythmSection");
    const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const note = (html: string, key: string) => new RegExp(`data-uncap-plays="${key}">([^<]*)<`).exec(text(html))?.[1] ?? null;
    const fieldTip = (html: string, key: string) => new RegExp(`<input[^>]*data-number-field="${key}"[^>]*>`).exec(text(html))?.[0].match(/\stitle="([^"]*)"/)?.[1] ?? null;
    const s = settingsFromSearchParams(new URLSearchParams("mode=paddle&pdsk=3"));
    expect([s.pdAuto, s.pdSkill]).toEqual([true, 3]); // (the link keeps the number)
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      const words = messages.Controls as Record<string, string>;
      const lt = ((key: string, values?: Record<string, unknown>) => String(new IntlMessageFormat(words[key] ?? key, locale).format(values as Record<string, string>))) as unknown as Translate;
      const render = (settings: SimulatorSettings, wide: boolean) =>
        renderToStaticMarkup(
          createElement(
            NextIntlClientProvider,
            { locale, messages, timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>,
            createElement(UnlimitedProvider as unknown as React.FC<{ on: boolean }>, { on: wide }, createElement(PaddleSection, { t: lt, search: "", matches: () => true, settings, update: () => {} })),
          ),
        );
      const top = messages.Uncap.playsAs.replace("{value}", "100%");
      const typed = messages.Uncap.beyondTip.split("{value}")[1].split(",")[0]; // ("runs as typed" in the locale's words)
      for (const wide of [true, false]) {
        const html = render(s, wide);
        expect([locale, wide, note(html, "pdSkill"), fieldTip(html, "pdSkill")]).toEqual([locale, wide, top, top]);
        expect([locale, wide, text(html).includes(typed)]).toEqual([locale, wide, false]);
      }
      expect([locale, note(render({ ...s, pdSkill: 0.85 }, true), "pdSkill"), note(render({ ...s, pdSkill: 1 }, true), "pdSkill")]).toEqual([locale, null, null]); // (a Skill the run plays as it is: nothing said)
    }
    // ...and 100% is what the controller plays: a Skill of 3 plans every catch, moves the platform and plays the game as 1 does
    expect([playedSkill(3), PERFECT_SKILL, controllerTopSpeed(3)]).toEqual([1, 1, controllerTopSpeed(1)]);
    const landing = { t: 0.8, x: 0.3, vx: 0.1, ceiling: false };
    expect(planCatch(landing, 0.2, 0.1, 0.02, 4, 3, 0.08, 0.9, 0.1, 0.7, 0.3)).toEqual(planCatch(landing, 0.2, 0.1, 0.02, 4, 1, 0.08, 0.9, 0.1, 0.7, 0.3));
    const run = (skill: number) => {
      const settings = { ...s, pdSkill: skill };
      const engine = createEngineForSettings(physicsConfigOfSettings(settings), "paddle", modeSettingsOfSettings(settings), 42);
      const view = engine.getPaddleView();
      const frames: number[][] = [];
      for (let i = 0; i < 60 * 40; i++) {
        engine.update(1000 / 60, 0);
        frames.push([view.bx, view.by, view.px, view.hits, view.misses]);
      }
      return frames;
    };
    const perfect = run(1);
    expect(perfect[perfect.length - 1][3]).toBeGreaterThan(10); // (a real game: catches, no misses)
    expect(perfect[perfect.length - 1][4]).toBe(0);
    expect(run(3)).toEqual(perfect);
    expect(run(0.5)).not.toEqual(perfect);
  });
});

// --- unlimited-sizes --- a tooltip that states its slider's range says it is the slider's usual range: past it the wide
// track and the number field go on, so "from 20 to 800" read as a limit the setting no longer has
describe("Tooltips: a slider's range is its usual range, not the setting's limit", () => {
  const CATALOGS = { en, pl, es } as const;
  type Locale = keyof typeof CATALOGS;
  /** The slider, as each locale names it: a tip that states a range and names the slider says the range is the slider's. */
  const SLIDER: Record<Locale, RegExp> = { en: /slider/i, pl: /suwak/i, es: /deslizador|el control/i };
  const number = (n: number, locale: Locale) => (locale === "en" ? String(n) : String(n).replace(".", ","));
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  /** Settings whose code still holds the slider's range, so the tip may state it as a limit (each one proven below). */
  const HELD_BY_CODE = new Set(["bdAnticipation"]);

  it("names the slider wherever the tip of an uncapped setting states the slider's own range, in en, pl and es", () => {
    const offenders: string[] = [];
    for (const locale of Object.keys(CATALOGS) as Locale[]) {
      const controls = CATALOGS[locale].Controls as Record<string, string>;
      for (const [key, range] of Object.entries(RANGES as unknown as Record<string, { min: number; max: number; step: number }>)) {
        const tip = controls[`${key}Tip`];
        if (typeof tip !== "string" || HELD_BY_CODE.has(key) || isBoundedKey(key) || !hasWideTrack(key, range)) continue;
        const ceiling = (MEMORY_CEILINGS as Record<string, number | undefined>)[key];
        if (ceiling !== undefined && ceiling <= range.max) continue; // (a true ceiling: the run stops where the slider does)
        const [lo, hi] = [escape(number(range.min, locale)), escape(number(range.max, locale))];
        const span = new RegExp(`(?<![\\d,.])${lo}\\s*×?\\s*(–|-|to|do|a|and|i|y)\\s*${hi}(?![\\d,])`);
        const upTo = new RegExp(`(up to|at most|do|najwyżej|hasta|como mucho)\\s+${hi}(?![\\d,])`, "i");
        if ((span.test(tip) || upTo.test(tip)) && !SLIDER[locale].test(tip)) offenders.push(`${locale} ${key}Tip: ${tip.slice(0, 90)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("states a held range only while its code holds it: the beat drop planner flies an obstruction in at most a beat early", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const plan = (anticipation: number) => {
      seed = 7;
      return [...planBeatDrop({ beats: Array.from({ length: 12 }, (_, i) => 1 + i * 0.5), period: 0.5, kinds: ["plank"], drift: 0.5, scroll: "endless", bounceHeight: 0.24, anticipation, random }).arriveStart];
    };
    expect(plan(3)).toEqual(plan(RANGES.bdAnticipation.max)); // (reword bdAnticipationTip when this cap goes)
    expect(plan(0.6)).not.toEqual(plan(RANGES.bdAnticipation.max));
  });

  it("says the Ball Count past its full-physics balls, a battle of any size and a clip of any length in every locale", () => {
    const tips = (key: string) => (Object.keys(CATALOGS) as Locale[]).map((locale) => (CATALOGS[locale].Controls as Record<string, string>)[key]);
    // a Ball Count past the team balls adds light crowd balls (uncapConfigOf in lib/physics/limits.ts), not a cap at six
    expect(tips("ballCountTip").map((tip) => /light crowd|lekkiego tłumu|multitud ligera/.test(tip))).toEqual([true, true, true]);
    const battle = (Object.keys(CATALOGS) as Locale[]).map((locale) => CATALOGS[locale].Modes.battle.description);
    expect(battle.filter((text) => /twenty|dwudziestu|veinte|\b20\b/i.test(text))).toEqual([]); // (btCount has no maximum)
    // a clip's length: 10 to 120 s on the slider, shorter (its meaningful floor) or longer when typed
    for (const text of (Object.keys(CATALOGS) as Locale[]).flatMap((locale) => [CATALOGS[locale].FAQ.q2.answer, CATALOGS[locale].Press.facts.exportValue])) expect([text, /(from|od|de) 10 (to|do|a) 120 (seconds|sekund|segundos)\./.test(text)]).toEqual([text, false]);
    expect(MEANINGFUL_FLOORS.recordingDuration).toEqual({ min: 0, above: true });
  });

  // --- unlimited-sizes --- (review fix) a typed Hits per Pane of 7 or more never thickens: stageHp() stops at 7 or the setting
  it("says the glass thickens every other stage only up to 7 or a higher typed number, as each stage's panes do", () => {
    expect([5, 6, 7, 10].map((hp) => [0, 2, 4, 8].map((stage) => stageHp(hp, stage)))).toEqual([
      [5, 6, 7, 7],
      [6, 7, 7, 7],
      [7, 7, 7, 7],
      [10, 10, 10, 10],
    ]);
    const qualifier: Record<Locale, string> = { en: `up to ${MAX_PANE_HP} or a higher typed number`, pl: `aż do ${MAX_PANE_HP} albo wyższej wpisanej liczby`, es: `hasta ${MAX_PANE_HP} o hasta un número escrito mayor` };
    for (const locale of Object.keys(CATALOGS) as Locale[]) {
      const tip = (CATALOGS[locale].Controls as Record<string, string>).glassHpTip;
      expect([locale, tip.includes(qualifier[locale])]).toEqual([locale, true]);
    }
  });

  // --- unlimited-sizes --- (review fix) the Battle card names the squares a run builds (256: ARENA FULL past it), on the squares
  it("names a true count of squares on the Battle card, the count on the squares in every locale, as the style guide shows it", () => {
    const n = MEMORY_CEILINGS.btCount;
    expect(resolveBattleSettings({ count: 1000 }).count).toBe(n);
    const cards = { en: `${n} squares`, pl: `${n} kwadratów`, es: `${n} cuadrados` } as const;
    for (const locale of Object.keys(CATALOGS) as Locale[]) {
      const card = CATALOGS[locale].Modes.battle.description;
      expect([locale, card.includes(cards[locale]), card.match(/\d+/g)?.map(Number)]).toEqual([locale, true, [n]]);
      expect([locale, /as many as you like|ile tylko zechcesz|tantos como quieras/i.test(card)]).toEqual([locale, false]);
    }
    expect(fs.readFileSync(path.join(__dirname, "..", "docs", "COPY-STYLE.md"), "utf8")).toContain(`| Modes.battle.description: ${en.Modes.battle.description} |`);
  });

  // --- unlimited-sizes --- (review fix) one way of saying it: every slider's tip that lets a typed number past the slider says
  // so in the usual-range sentence, and names the most a run builds wherever a memory-safety ceiling lies past the slider
  const LOCALES = Object.keys(CATALOGS) as Locale[];
  const flatten = (node: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> => {
    if (typeof node === "string") out[prefix] = node;
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  };
  const FLAT: Record<Locale, Record<string, string>> = { en: flatten(en), pl: flatten(pl), es: flatten(es) };
  /** Every panel slider's tip (its dotted message key) with the setting the slider sets: its settingKey, else RANGES.<key>. */
  const sliderTips = (): { tip: string; key: string | undefined }[] => {
    const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : d.name.endsWith(".tsx") ? [path.join(dir, d.name)] : []));
    const out = new Map<string, { tip: string; key: string | undefined }>();
    for (const file of files(path.join(__dirname, "..", "src", "components", "simulator"))) {
      const text = fs.readFileSync(file, "utf8");
      for (let at = text.indexOf("<Slider"); at >= 0; at = text.indexOf("<Slider", at + 7)) {
        if (!/\s/.test(text[at + 7] ?? "")) continue; // (<SliderTrack, <Sliders…)
        let end = at + 7;
        for (let depth = 0; end < text.length && !(depth === 0 && text.startsWith("/>", end)); end++) depth += text[end] === "{" ? 1 : text[end] === "}" ? -1 : 0;
        const element = text.slice(at, end);
        const tipAttr = /\btipKey=(?:"(\w+)"|\{([^}]*)\})/.exec(element);
        if (!tipAttr) continue;
        const key = /\bsettingKey="(\w+)"/.exec(element)?.[1] ?? /\brange=\{RANGES\.(\w+)\}/.exec(element)?.[1];
        const tips = tipAttr[1] ? [tipAttr[1]] : [...(tipAttr[2] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]);
        for (const tip of tips) for (const dotted of Object.keys(FLAT.en).filter((k) => k.endsWith(`.${tip}`))) out.set(`${dotted} ${key}`, { tip: dotted, key });
      }
    }
    return [...out.values()];
  };
  /** The usual-range sentence in each locale (a range from an off value: "…ends at 12…"). */
  const ONE_WAY: Record<Locale, RegExp> = {
    en: /The slider's usual range (is \S+ to \S+|ends at \S+), and a typed number goes past it\./,
    pl: /Zwykły zakres suwaka (to \S+|kończy się na \S+), a wpisana liczba może go przekroczyć\./,
    es: /El rango habitual del deslizador (es de \S+ a \S+|termina en \S+), y un número escrito puede superarlo\./,
  };
  /** The other ways the panel said it: "(1–10 on the slider; type any longer time)", "(no maximum; …)", "normal range"… */
  const OTHER_WAYS: Record<Locale, RegExp> = {
    en: /on the slider|the slider goes to|slider covers|normal range|no upper limit|no maximum|can be typed|type any|any number typed|any (whole )?number from|any width from|from \d+ up\b/i,
    pl: /na suwaku|suwak sięga|suwak obejmuje|bez górnej granicy|można wpisać|wpisz dowoln|wpisana dowolna|dowolna liczba wpisana|dowoln\S* (liczb\S* )?(całkowit\S* )?od \d/i,
    es: /en el control|el deslizador llega|deslizador cubre|control deslizante cubre|rango normal|sin máximo|sin límite superior|se puede escribir|escribe cualquier|cualquier número (entero )?(desde|escrito)|cualquiera desde/i,
  };

  it("says a typed number past the slider one way in every slider's tip, and calls the slider's range its usual range, in en, pl and es", () => {
    const tips = sliderTips();
    expect(tips.length).toBeGreaterThan(300);
    const offenders: string[] = [];
    for (const { tip } of tips) {
      for (const locale of LOCALES) {
        const text = FLAT[locale][tip];
        if (OTHER_WAYS[locale].test(text)) offenders.push(`${locale} ${tip}: ${text.slice(0, 100)}`);
        else if (ONE_WAY.en.test(FLAT.en[tip]) !== ONE_WAY[locale].test(text)) offenders.push(`${locale} ${tip} (not the usual-range sentence): ${text.slice(0, 100)}`);
      }
    }
    // the gate weights' tip, the Wide sliders switch and a value past the slider name the same range the same way
    const USUAL: Record<Locale, RegExp> = { en: /usual range/, pl: /zwykł\S* zakres/i, es: /rango habitual/ };
    for (const key of ["Controls.mpGateMixTip", "Controls.comfortMarkTip", "Unlimited.tip", "Uncap.beyondTip"]) for (const locale of LOCALES) if (!USUAL[locale].test(FLAT[locale][key]) || OTHER_WAYS[locale].test(FLAT[locale][key])) offenders.push(`${locale} ${key}: ${FLAT[locale][key]}`);
    expect(offenders).toEqual([]);
  });

  it("names the most a run builds in every slider's tip that lets a typed number past the slider, wherever a memory-safety ceiling lies past it", () => {
    const AT_MOST: Record<Locale, string> = { en: "at most", pl: "najwyżej", es: "como mucho" };
    const offenders: string[] = [];
    let named = 0;
    for (const { tip, key } of sliderTips()) {
      const ceiling = key === undefined ? undefined : (MEMORY_CEILINGS as Record<string, number | undefined>)[key];
      const range = key === undefined ? undefined : (RANGES as unknown as Record<string, { max: number } | undefined>)[key];
      if (ceiling === undefined || !range || ceiling <= range.max || !ONE_WAY.en.test(FLAT.en[tip])) continue;
      named++;
      const digits = String(ceiling).replace(/\B(?=(\d{3})+(?!\d))/g, "[,.\\s\\u00a0\\u202f]?"); // (5,000 · 5000 · 10 000 · 10.000)
      for (const locale of LOCALES) if (!new RegExp(`${AT_MOST[locale]} ${digits}(?!\\d)`).test(FLAT[locale][tip])) offenders.push(`${locale} ${tip} (${key} stops at ${ceiling}): ${FLAT[locale][tip].slice(0, 100)}`);
    }
    expect(offenders).toEqual([]);
    expect(named).toBeGreaterThanOrEqual(45);
  });

  it("names the Ball Size control by the panel's own label in every tip that names it, in pl and es too", () => {
    const named = Object.keys(FLAT.en).filter((key) => key !== "Controls.ballSize" && FLAT.en[key].includes(en.Controls.ballSize));
    expect(named.length).toBeGreaterThanOrEqual(4);
    // (Polish declines the label's first word: "przy wybranym Rozmiarze piłki")
    const label: Record<Exclude<Locale, "en">, RegExp> = { pl: new RegExp(pl.Controls.ballSize.replace(/^(\p{L}+)/u, "$1\\p{L}*"), "iu"), es: new RegExp(es.Controls.ballSize, "i") };
    for (const key of named) expect([key, label.pl.test(FLAT.pl[key]), label.es.test(FLAT.es[key])]).toEqual([key, true, true]);
  });

  it("says a typed length, not a typed clip, in the FAQ and the press facts, in every locale", () => {
    const faq: Record<Locale, string> = { en: "you can type a shorter or longer length", pl: "można wpisać krótszy lub dłuższy czas", es: "se puede escribir una duración más corta o más larga" };
    for (const locale of LOCALES) expect([locale, CATALOGS[locale].FAQ.q2.answer.includes(faq[locale])]).toEqual([locale, true]);
    expect(es.Press.facts.exportValue).toContain("o una duración más corta o más larga si se escribe");
    for (const text of LOCALES.flatMap((locale) => [CATALOGS[locale].FAQ.q2.answer, CATALOGS[locale].Press.facts.exportValue])) expect([text, /longer clip|dłuższy klip|un clip más|más cortos o más largos/.test(text)]).toEqual([text, false]);
  });
});
