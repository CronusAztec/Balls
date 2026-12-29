"use client";

/*
 * --- unlimited --- The panel side of No limits, --- uncap-all --- now the "Wide sliders" switch: every value is uncapped
 * whatever the switch (lib/uncap.ts) and every slider has a number field next to it (NumberField.tsx, rendered by the
 * shared `Slider`). With the switch on, a slider of an uncapped setting gets a wide track: linear across its comfort range,
 * logarithmic above it up to its top (`sliderCeiling()`). Off, the track keeps its comfort range and pins at its end for a
 * value beyond it.
 * --- unlimited-sizes --- The switch is on by default (`inf=0` gives the comfort tracks back). A slider names its setting
 * (`settingKey`), so an inline range – the Teams ball count, a hand-written track – widens too; a slider that names none is
 * still found by its range object (the panel passes `RANGES.<key>`). The wide track's input holds the setting's own value
 * across the comfort range (a tool or a test reads and sets "4", as on a plain track) and an encoded position past it.
 */
import { createContext, useContext, type ReactNode } from "react";
import { RANGES, unlimitedSettingKeys } from "@/lib/settings";
import { LINEAR_SPAN, SLIDER_SPAN, hasWideTrack, isBoundedKey, isIntegerRange, moveWideTap, sliderPosition, sliderValue, startWideTap, wideTrackTapValue, type NumericRange, type WideTap } from "@/lib/unlimited"; // (--- wide-tap --- startWideTap, moveWideTap, wideTrackTapValue)
import { floorOf, formatCompact, type NumberRules } from "@/lib/uncap";

/** Whether the Wide sliders switch is on for the panel (Controls.tsx provides it; --- unlimited-sizes --- on by default). */
export const UnlimitedContext = createContext(true);

export function UnlimitedProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <UnlimitedContext.Provider value={on}>{children}</UnlimitedContext.Provider>;
}

/** Range object → the uncapped setting it belongs to (computed once). */
let rangeKeys: Map<object, string> | null = null;
export function keyOfRange(range: object): string | undefined {
  if (!rangeKeys) {
    rangeKeys = new Map();
    const ranges = RANGES as unknown as Record<string, object>;
    for (const key of unlimitedSettingKeys()) if (ranges[key]) rangeKeys.set(ranges[key], key);
  }
  return rangeKeys.get(range);
}

/**
 * The key a slider's wide track is drawn for while Wide sliders is on, else null (the slider keeps its comfort track):
 * --- unlimited-sizes --- the setting it names (`settingKey`) or the one its range object belongs to, when the track has
 * room past the comfort range (`hasWideTrack()`: a count whose ceiling is the slider's end has none). `top` is the track's
 * own end for a value that is not a setting (the clips of a batch).
 */
export function useUnlimitedKey(range: NumericRange, settingKey?: string, top?: number): string | null {
  const on = useContext(UnlimitedContext);
  if (!on) return null;
  const key = settingKey ?? keyOfRange(range);
  return key && !isBoundedKey(key) && hasWideTrack(key, range, top) ? key : null;
}

/**
 * --- uncap-all --- The number field's rules for a slider: the sensible minimum (none for a signed setting) and whole
 * numbers. --- unlimited-sizes --- The minimum is the setting's meaningful floor (`MEANINGFUL_FLOORS`): a Spin of 0 or a
 * 3 s clip is typed, not refused.
 */
export function rulesForRange(range: NumericRange, key: string | undefined = keyOfRange(range)): NumberRules {
  const floor = floorOf(key, range);
  return { min: Number.isFinite(floor.min) ? floor.min : undefined, ...(floor.above ? { above: true } : {}), integer: isIntegerRange(range) };
}

// --- panel-foot --- (round five S3.3) the wide track in the site's own colours. It drew its empty part in a grey of its
// own and the part past the comfort range in a brown, on every slider, all the time (Wide sliders is on by default): a
// warning colour with nothing to warn about. Now the track is the panel's own surface (as a plain slider's, sliderStyle()), the fill
// the ink, the comfort range's end a 1 px tick on the empty track, and amber only where the thumb is past that end.
/** Amber, the ground's own warning colour: the fill past the comfort range, and only there. */
export const WIDE_TRACK_AMBER = "var(--color-warn)";

/** The wide track for a slider position (0 … `SLIDER_SPAN`): the ink up to the thumb, amber past the comfort range. */
export function trackStyle(pos: number) {
  const pct = (pos / SLIDER_SPAN) * 100;
  const normal = (LINEAR_SPAN / SLIDER_SPAN) * 100;
  const fill = pos > LINEAR_SPAN ? `var(--color-ink) 0%, var(--color-ink) ${normal}%, ${WIDE_TRACK_AMBER} ${normal}%, ${WIDE_TRACK_AMBER} ${pct}%` : `var(--color-ink) 0%, var(--color-ink) ${pct}%`;
  // (the tick stands on the empty track only: once the fill reaches the comfort range's end the fill's own colour change marks it)
  const empty = pos < LINEAR_SPAN ? `var(--color-surface-3) ${pct}%, var(--color-surface-3) ${normal}%, var(--color-line-strong) ${normal}%, var(--color-line-strong) calc(${normal}% + 1px), var(--color-surface-3) calc(${normal}% + 1px)` : `var(--color-surface-3) ${pct}%`;
  return {
    background: `linear-gradient(to right, ${fill}, ${empty}, var(--color-surface-3) 100%)`,
    accentColor: "var(--color-ink)",
  };
}

// --- unlimited-sizes --- the wide track's input value: the setting's own value across the comfort range, a position past it
/**
 * The value the wide track's `<input type="range">` holds for `value`: the value itself inside the comfort range (pinned
 * at its start below it), and past the range's end its logarithmic position mapped onto a second span as long as the range
 * (`min` … `max + (max − min)`), so the thumb sits where `sliderPosition()` puts it.
 */
export function wideInputValue(key: string, value: number, range: NumericRange, top?: number): number {
  if (!(value > range.max)) return Number.isFinite(value) && value > range.min ? value : range.min;
  const pos = sliderPosition(key, value, range, top);
  return range.max + ((range.max - range.min) * (pos - LINEAR_SPAN)) / (SLIDER_SPAN - LINEAR_SPAN);
}

/** The setting's value for the wide track's input value (the inverse of `wideInputValue()`): snapped to the step inside the comfort range. */
export function wideTrackValue(key: string, input: number, range: NumericRange, top?: number): number {
  const span = range.max - range.min;
  if (!(span > 0) || !Number.isFinite(input)) return range.min;
  // (inside the comfort range the position is linear – sliderValue() snaps it to the step – and past it the second span's)
  if (!(input > range.max)) return sliderValue(key, (LINEAR_SPAN * (input - range.min)) / span, range, top);
  return sliderValue(key, LINEAR_SPAN + ((SLIDER_SPAN - LINEAR_SPAN) * (input - range.max)) / span, range, top);
}

// --- unlimited-sizes --- the keyboard on the wide track. Its input has step="any" (the encoded span past the comfort range is
// continuous), so a native arrow press moves 1/100 of the input – which wideTrackValue() snaps back to the step on every range
// of fewer than ~25 steps: the value never moved. The track takes the keys itself.
/** Log-track positions (of `SLIDER_SPAN`) an arrow press moves past the comfort range: 1/100 of its span. */
export const WIDE_KEY_NOTCH = 5;
/** Log-track positions a Page Up / Page Down press moves past the comfort range: 1/10 of its span. */
export const WIDE_PAGE_NOTCH = 50;

/**
 * The value a key press on the wide track of `key` sets for `value`, or null for a key it leaves to the browser. Inside the
 * comfort range an arrow moves one step of the range's grid and Page Up / Page Down a tenth of the range, as on the plain
 * track; from the range's end on, a notch of the log track (a notch that rounds back to the same value moves on until the
 * value changes), so a press up from the range's end always leaves it. Home and End go to the track's start and its top. A
 * value below the slider's start (a meaningful floor) or above the track's top stays put on a press that would move it the
 * wrong way.
 */
export function wideTrackKeyValue(key: string, value: number, range: NumericRange, keyName: string, top?: number): number | null {
  const topValue = sliderValue(key, SLIDER_SPAN, range, top);
  if (keyName === "Home") return range.min;
  if (keyName === "End") return topValue;
  const up = keyName === "ArrowRight" || keyName === "ArrowUp" || keyName === "PageUp";
  const down = keyName === "ArrowLeft" || keyName === "ArrowDown" || keyName === "PageDown";
  if (!up && !down) return null;
  const page = keyName === "PageUp" || keyName === "PageDown";
  const v = Number.isFinite(value) ? value : range.min;
  if (down && v <= range.min) return v;
  if (up && v >= topValue) return v;
  if (up ? v < range.max : v <= range.max) {
    // the comfort range: whole steps on its grid (a value off the grid goes to the next grid point that way)
    const step = range.step > 0 ? range.step : (range.max - range.min) / 100;
    const steps = page ? Math.max(1, Math.round((range.max - range.min) / 10 / step)) : 1;
    const at = (v - range.min) / step;
    const k = up ? Math.floor(at + 1e-9) + steps : Math.ceil(at - 1e-9) - steps;
    const next = Number((range.min + k * step).toFixed(6));
    if (down) return next < range.min ? range.min : next;
    if (!(next > range.max)) return next;
    // (a step past the range's end – an end off the grid, a page – goes on into the log track from that end)
  }
  // past it: notches of the log track, until the value changes
  const notch = page ? WIDE_PAGE_NOTCH : WIDE_KEY_NOTCH;
  let pos = Math.min(SLIDER_SPAN, sliderPosition(key, up && v < range.max ? range.max : v, range, top));
  for (let i = 0; i <= SLIDER_SPAN / WIDE_KEY_NOTCH; i++) {
    pos += up ? notch : -notch;
    if (down && pos <= LINEAR_SPAN) return range.max;
    if (up && pos >= SLIDER_SPAN) return topValue;
    const next = sliderValue(key, pos, range, top);
    if (up ? next > v : next < v) return next;
  }
  return v;
}
// --- end unlimited-sizes ---

export interface WideTrackProps {
  settingKey: string;
  /** The track's aria-label (--- unlimited-sizes --- none when a `<label htmlFor>` names it). */
  label?: string;
  value: number;
  range: NumericRange;
  onChange: (v: number) => void;
  disabled?: boolean;
  /** --- unlimited-sizes --- The track's own end (a count that is not a setting); the setting's ceiling otherwise. */
  top?: number;
  /** --- unlimited-sizes --- Extra classes (a hand-written track's own look) and the input's id (a <label htmlFor>). */
  className?: string;
  id?: string;
  /** --- unlimited-sizes --- data-testid of the input (a hand-written track's own, for the smoke test). */
  testId?: string;
  /** --- slow-motion --- (review fix) The id of a note that describes the track (an overridden slider's "Slow motion is off" note). */
  describedBy?: string;
  /** --- review fix (unlimited-sizes) --- The value as the control shows it ("25 %", "3.0 s"), said instead of the bare number. */
  valueText?: string;
}

// --- wide-tap --- (round four S4.3, D9) the finger or pen pressing each wide track, followed from its press to the track's
// change (lib/unlimited.ts): kept beside the input element, not in React state, so the track stays a plain function
const wideTaps = new WeakMap<HTMLInputElement, WideTap>();
/**
 * How long a lifted finger's press is still followed when no change event of the track forgot it (a tap on the thumb itself
 * changes nothing): long enough for the change that follows the lift, short enough that a screen reader's own step on the
 * track later is never taken for the tap.
 */
export const WIDE_TAP_FORGET_MS = 250;

/** The Wide sliders track: the comfort range linear, a logarithmic extension up to its top (the number field takes anything else). */
export function WideTrack({ settingKey, label, value, range, onChange, disabled, top, className, id, testId, describedBy, valueText }: WideTrackProps) {
  const pos = sliderPosition(settingKey, value, range, top);
  return (
    <input
      id={id}
      type="range"
      min={range.min}
      max={range.max + (range.max - range.min)}
      step="any"
      value={wideInputValue(settingKey, value, range, top)}
      disabled={disabled}
      onPointerDown={(e) => {
        // --- wide-tap --- (D9) a finger's or a pen's press is followed (a mouse's is not: its click jumps as it always did)
        const tap = startWideTap(e.pointerType, e.clientX, e.clientY, value);
        if (tap) wideTaps.set(e.currentTarget, tap);
        else wideTaps.delete(e.currentTarget);
      }}
      onPointerMove={(e) => {
        // --- wide-tap --- a finger that moved past the slop drags: the track follows it past the comfort range
        const tap = wideTaps.get(e.currentTarget);
        const moved = tap ? moveWideTap(tap, e.clientX, e.clientY) : null;
        if (tap && moved && moved !== tap) wideTaps.set(e.currentTarget, moved);
      }}
      onPointerUp={(e) => {
        // --- wide-tap --- (the change after the lift still reads the press; a press nothing changed is forgotten after it)
        const el = e.currentTarget;
        const tap = wideTaps.get(el);
        if (tap) window.setTimeout(() => wideTaps.get(el) === tap && wideTaps.delete(el), WIDE_TAP_FORGET_MS);
      }}
      onPointerCancel={(e) => wideTaps.delete(e.currentTarget) /* --- wide-tap --- (the browser took the touch: a scroll, no tap) */}
      onChange={(e) => {
        const tapped = wideTrackValue(settingKey, Number(e.target.value), range, top);
        // --- wide-tap --- (D9) a tap far along the track stops at the comfort range's end. The press is forgotten on the
        // track's change event, not on the finger's lift: that event comes after the lift and can carry the tapped value again
        const tap = wideTaps.get(e.currentTarget) ?? null;
        if (e.nativeEvent.type === "change") wideTaps.delete(e.currentTarget);
        onChange(wideTrackTapValue(tap, settingKey, tapped, range, top));
      }}
      onKeyDown={(e) => {
        // --- unlimited-sizes --- (the arrows, Page Up / Down, Home and End: a step, a log notch, the ends – wideTrackKeyValue())
        wideTaps.delete(e.currentTarget); // --- wide-tap --- (a key press is no tap)
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const next = wideTrackKeyValue(settingKey, value, range, e.key, top);
        if (next === null) return;
        e.preventDefault();
        if (next !== value) onChange(next);
      }}
      className={className ?? "w-full h-2 bg-surface-2 rounded appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150"}
      style={trackStyle(pos)}
      aria-label={label}
      aria-valuetext={valueText ?? formatCompact(value)}
      aria-describedby={describedBy}
      data-unlimited-slider={settingKey}
      data-testid={testId}
    />
  );
}
