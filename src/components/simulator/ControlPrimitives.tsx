"use client";

import { Fragment, createContext, useContext, useId, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Tooltip from "./Tooltip";
import { TimelineSliderValue, useTimelineSlider } from "./timelineLive"; // --- timeline ---
import { WideTrack, keyOfRange, rulesForRange, useUnlimitedKey } from "./unlimitedSlider"; // --- unlimited --- (--- uncap-all --- the Wide sliders track)
// --- uncap-all --- a number field next to every slider, the track pinned at its end beyond its comfort range
import NumberField from "./NumberField";
import { writtenValue } from "./fieldUnit"; // --- plate-redesign --- (the unit goes into the field, a word beside it)
import { beyondSlider, fieldDisplay, formatBound, formatCompact, memoryCeiling, type NumberRules } from "@/lib/uncap";
import { sliderCeiling } from "@/lib/unlimited"; // --- unlimited-sizes --- (a log track continues past its comfort range)
import { pageWritten } from "@/lib/pageNumbers"; // --- plate-redesign ---
import { logTrackEnd, logTrackPosition, logTrackValue, type LogTrackSpec } from "./logTrack"; // --- low-findings-2 ---

/*
 * Building blocks of the controls panel, shared by Controls.tsx and the feature sections in
 * ./sections. They are module-level components (not closures inside Controls) so React keeps
 * their DOM between renders: inputs keep focus while typing.
 */

export type Translate = ReturnType<typeof useTranslations>;
export type Matcher = (key: string) => boolean;

/** The track of a range input: the ink up to the value, then the empty track (globals.css draws it 2 px high). */
export function sliderStyle(value: number, min: number, max: number) {
  const raw = ((value - min) / (max - min)) * 100;
  const pct = raw > 100 ? 100 : raw < 0 || !(raw === raw) ? 0 : raw; // --- uncap-all --- (the fill pins at the track's end for a value beyond it)
  return {
    background: `linear-gradient(to right, var(--color-ink) 0%, var(--color-ink) ${pct}%, var(--color-surface-3) ${pct}%, var(--color-surface-3) 100%)`,
    accentColor: "var(--color-ink)",
  };
}

/*
 * --- plate-redesign --- Buttons and choices of the panel, told apart by their shape. A choice among a few is one outlined box of
 * joined cells (`segBox` round `segCell`), the chosen cell filled with the ink, as the kit's Segmented. A switch in a word, or one of
 * several that may be on together, is a chip of its own (`onBtn`, `offBtn`), filled the same way when on. What only does something
 * is an outlined button standing alone (`actBtn`). None of them is the stage's solid button.
 */
export const onBtn = "border border-ink bg-ink text-bg";
export const offBtn = "border border-line-strong text-ink-2 hover:border-ink hover:text-ink";
export const segBox = "overflow-clip rounded-md pr-px pb-px";
/** One cell of a `segBox`: its edges lie on its neighbours' (the box clips the outermost to its corners). */
export const segCell = (on: boolean) => `-mr-px -mb-px min-w-0 cursor-pointer border border-line-strong px-1.5 py-1.5 text-xs font-medium transition-colors focus-visible:-outline-offset-4 disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-ink text-bg focus-visible:outline-bg" : "text-ink-2 hover:bg-surface-1 hover:text-ink"}`;
/** A word that is on or off, alone or among several that may be on together. */
export const chipBtn = (on: boolean) => `rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${on ? onBtn : offBtn}`;
export const actBtn = `rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${offBtn}`;
/** Styling of the <select> pickers in the panel. */
export { selectClass } from "@/components/ui/Field";

/** --- plate-redesign --- Facts on one running line with a dot between them. A fact stays whole and the dot stays with the fact before it, so a wrapped line never begins with one. */
export function DottedFacts({ facts }: { facts: ReactNode[] }) {
  const shown = facts.filter(Boolean);
  return shown.map((fact, i) => (
    <Fragment key={i}>
      <span className="inline-block">
        {fact}
        {i < shown.length - 1 && " ·"}
      </span>{" "}
    </Fragment>
  ));
}

/** --- plate-redesign --- What a row of a list can do, as a text link (44 px tall on a touch screen). */
export const rowBtn = "text-link inline-flex min-h-7 cursor-pointer items-center gap-1.5 text-left text-sm disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline aria-disabled:cursor-not-allowed aria-disabled:text-ink-3 aria-disabled:no-underline [@media(pointer:coarse)]:min-h-11";
/** The same for what deletes. */
export const rowDangerBtn = `${rowBtn} [&:not(:disabled)]:text-danger`;
/** --- plate-redesign --- The label of a file picker: its input lies inside it unseen (`sr-only`, never `hidden`, which no key reaches), so the label shows the ring. */
export const fileLabel = "relative cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink";
/** --- plate-redesign --- A place to drop a file: a dashed line, the ink's while a file is over it. */
export const dropZone = (over: boolean) => `${fileLabel} flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-dashed px-4 py-2.5 text-sm font-medium transition-colors ${over ? "border-ink bg-surface-2 text-ink" : "border-line-strong text-ink-2 hover:border-ink hover:text-ink"}`;
/** --- plate-redesign --- An icon alone at a row's end (close, remove, download): 32 px, 44 px on a touch screen. */
export const rowIconBtn = "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 [@media(pointer:coarse)]:size-11";
/** --- plate-redesign --- A tab among a few: a word, the open one over a 2 px ink line (its row has the hairline). */
export const tabWord = (on: boolean) => `-mb-px min-h-9 shrink-0 cursor-pointer border-b-2 text-md whitespace-nowrap [@media(pointer:coarse)]:min-h-11 ${on ? "border-ink font-semibold text-ink" : "border-transparent text-ink-2 hover:text-ink"}`;

/** --- plate-redesign --- Progress: a 2 px line in the ink. */
export function ProgressLine({ pct, label, className = "" }: { pct: number; label?: string; className?: string }) {
  return (
    <div className={`h-0.5 overflow-hidden bg-surface-3 ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div className="h-full bg-ink transition-[width] duration-150" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** The neutral card a control stands on of its own (a search result; --- slow-motion --- the Slow motion row). */
export const controlCard = "border-b border-line pb-3"; // --- plate-redesign --- (a ruled row, no card)

/** Wraps a control so the search box can show it on its own (or hide it) by its label key. */
export function Searchable({ search, matches, labelKey, children }: { search: string; matches: Matcher; labelKey: string; children: ReactNode }) {
  if (!search) return <>{children}</>;
  if (!matches(labelKey)) return null;
  // --- review fix (site-redesign) --- the card names its key: the command palette finds the control it jumped to by it
  return (
    <div className={controlCard} data-search-key={labelKey}>
      {children}
    </div>
  );
}

/*
 * --- slow-motion --- (review fix) A control another switch overrides (the Slow motion switch off: the near-miss slow
 * motion and its sliders, KO Slow Motion; never a control that stays live, like the String Battle duel, which has a note
 * alone): the Toggles and Sliders inside an Overridden (sections/UnlimitedSection.tsx) read this.
 * They dim their label to ink-3 (5:1 or more on every panel surface, where opacity 0.6 left 3.6:1) and their track or switch
 * graphic, never an ancestor of the tooltip (whose bubble would turn see-through), and they name the note that says why
 * through aria-describedby. Null outside an Overridden: the controls render as they always did.
 */
export const ControlOverride = createContext<{ describedBy?: string } | null>(null);
/** The classes of an overridden control's track or switch graphic (decorative or a range input: no text, no tooltip in it). */
export const overriddenTrack = "opacity-60";

export function Slider({
  t,
  search,
  matches,
  labelKey,
  tipKey,
  value,
  range,
  onChange,
  display,
  disabled,
  log,
  settingKey: namedKey,
  rules,
  plays,
  playsDisplay,
  displayBeyond,
  built,
}: {
  t: Translate;
  search: string;
  matches: Matcher;
  labelKey: string;
  tipKey?: string;
  value: number;
  range: { min: number; max: number; step: number };
  onChange: (v: number) => void;
  display?: string;
  disabled?: boolean;
  /** --- low-findings-2 --- a logarithmic track (logTrack.ts) from `low` to the range's maximum, `perDecade` positions a decade. */
  log?: { low: number; perDecade: number };
  /**
   * --- unlimited-sizes --- The setting this slider sets, for a range that is not its `RANGES` entry (an inline range: the
   * Teams ball count); without it the setting is found by the range object.
   */
  settingKey?: string;
  /**
   * --- unlimited-sizes --- The number field's rules where they are not a setting's (`rulesForRange()`): a Mode Lab parameter's
   * floor and top are the bounds its Blueprint's language holds that number to, never the slider's ends.
   */
  rules?: NumberRules;
  /**
   * --- unlimited-sizes --- The value the run plays, where it may not be `value`: a Mode Lab parameter's number in the spec the
   * game plays (a link's value past the language's bound is changed there), or null when the game no longer has that number
   * (a pattern past the obstacle ceiling dropped). When it differs, the slider says so (Uncap.playsAs, Uncap.playsNone) in a
   * note and in the tooltips, never that the value runs as typed.
   */
  plays?: number | null;
  /**
   * --- uncap-all --- (review fix) `plays` written the way `display` writes a value, in its unit ("100%", "1.00 beats"): a
   * mode's own top (Beat Drop's Fly-in Time, Bullseye's Chaos) says what it plays in the unit its label shows. Without it the
   * note says the bare number in the page's number format.
   */
  playsDisplay?: string;
  /**
   * --- unlimited-sizes --- `display` is written for a value past the comfort range too (Mode Lab's: its unit and the page's
   * number format, a huge or tiny value kept short): the label shows it there, in the warning tint, instead of the bare short
   * number (formatCompact()) a slider whose display only knows its comfort range shows.
   */
  displayBeyond?: boolean;
  /**
   * --- unlimited-sizes --- (review fix) The most of this value the run builds, where a ceiling across settings cuts it below its
   * own memory-safety ceiling (the Double Pendulum's pendulums by their arms, `chainCountCeiling()`): the note says that number.
   */
  built?: number;
}) {
  // --- timeline --- while keyframes drive this setting the slider shows its live value, locked, with an AUTO badge
  const live = useTimelineSlider(labelKey);
  const shown = live ? live.value : value;
  // --- unlimited --- with Wide sliders on, an uncapped setting's slider goes logarithmic past its range
  const wideKey = useUnlimitedKey(range, namedKey);
  // --- uncap-all --- the number field (always), the track pinned at its end beyond the comfort range, the memory ceiling note
  const settingKey = namedKey ?? keyOfRange(range);
  const beyond = !live && beyondSlider(value, range);
  const ceiling = Math.min(built ?? value, settingKey ? memoryCeiling(settingKey, value) : value);
  const label = t(labelKey);
  const u = useTranslations("Uncap");
  const locale = useLocale(); // --- unlimited-sizes --- (review fix) (what a value plays, exactly and in the page's number format)
  const overridden = useContext(ControlOverride); // --- slow-motion --- (review fix) dimmed label and track, the note named
  const describedBy = overridden?.describedBy;
  // --- unlimited-sizes --- a value the run plays otherwise (a Mode Lab link's past its game's bounds): what it plays instead
  const changed = plays !== undefined && !live && plays !== value ? (plays === null ? u("playsNone") : u("playsAs", { value: playsDisplay ?? formatBound(plays, locale) })) : undefined;
  const track = log ? (
    // --- unlimited-sizes --- with Wide sliders on the log track goes on past the comfort range to the track's top (every decade the same length)
    <LogTrackInput log={{ ...log, high: wideKey ? sliderCeiling(wideKey, range) : range.max, min: range.min }} label={label} value={shown} valueText={display ?? String(shown)} onChange={onChange} disabled={disabled || !!live} beyond={beyond && !wideKey} describedBy={describedBy} />
  ) : wideKey && !live ? (
    <WideTrack settingKey={wideKey} label={label} value={value} range={range} onChange={onChange} disabled={disabled} describedBy={describedBy} valueText={pageWritten(formatCompact(value), locale)} />
  ) : (
    <span className={`relative flex w-full items-center ${beyond ? "rounded-md ring-1 ring-warn/40" : ""}`} title={changed ?? (beyond ? u("beyondTip", { value: formatCompact(value), min: formatCompact(range.min), max: formatCompact(range.max) }) : undefined)} data-beyond={beyond ? "1" : undefined}>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={shown}
        disabled={disabled || !!live}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        style={sliderStyle(shown, range.min, range.max)}
        aria-label={label}
        aria-describedby={describedBy}
      />
    </span>
  );
  return (
    <Searchable search={search} matches={matches} labelKey={labelKey}>
      {/* --- plate-redesign --- the house slider row (SliderHead): the label and its number field on one line, the 2 px track under them */}
      <div className="space-y-0.5" data-uncap-slider={settingKey ?? labelKey}>
        <SliderHead
          label={label}
          tip={tipKey && t(tipKey)}
          dim={!!overridden}
          value={shown}
          range={range}
          display={display ?? String(value)}
          said={live ? <TimelineSliderValue t={t} live={live} fallback={null} /> : beyond ? (displayBeyond && display !== undefined ? display : formatCompact(value)) : undefined}
          tone={beyond ? "warn" : "quiet"}
          onCommit={onChange}
          rules={rules ?? rulesForRange(range, settingKey)}
          disabled={disabled || !!live}
          settingKey={settingKey ?? labelKey}
          describedBy={describedBy}
          changedTip={changed}
        />
        <div className="flex h-5 items-center">
          {overridden ? (
            <span className={`flex w-full items-center ${overriddenTrack}`} data-overridden-track="">
              {track}
            </span>
          ) : (
            track
          )}
        </div>
        {ceiling < value && <p className="text-xs text-warn">{u("memoryCeiling", { value: formatBound(ceiling, locale) /* --- unlimited-sizes --- (review fix) (1,024, never 1.02K) */ })}</p>}
        {changed && (
          <p className="text-xs text-warn" data-uncap-plays={settingKey ?? labelKey}>
            {changed}
          </p>
        )}
      </div>
    </Searchable>
  );
}

/**
 * --- plate-redesign --- The first line of a house slider row: the label, the value's words where the field cannot say them, and
 * the number field with its unit inside (fieldUnit.ts). A value the field says whole stays for a screen reader alone. Shared by
 * `Slider` and `SliderRow` (the rows drawn by hand), so every slider of the studio is set the same.
 */
function SliderHead({ label, tip, dim = false, htmlFor, value, range, display, said, tone = "quiet", onCommit, rules, disabled, settingKey, describedBy, changedTip, fieldLabel, fieldTestId, aside, mark, note }: { note?: string; label: string; mark?: string; tip?: string; dim?: boolean; /** The track's id, where a `<label htmlFor>` names it. */ htmlFor?: string; value: number; range: { min: number; max: number; step: number }; display?: string; /** Words that stand beside the field whatever it shows (a keyframed value, one past the track's end). */ said?: ReactNode; tone?: "quiet" | "warn"; onCommit: (v: number) => void; rules: NumberRules; disabled?: boolean; settingKey: string; describedBy?: string; changedTip?: string; /** The field's name, where it is not the label. */ fieldLabel?: string; fieldTestId?: string; aside?: ReactNode }) {
  const locale = useLocale();
  const written = said === undefined ? writtenValue(display, value, fieldDisplay(value, range).text, range.max) : {};
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <label className={`flex min-w-0 flex-1 items-center justify-between gap-3 text-md ${dim ? "text-ink-3" : "text-ink-2"}`} htmlFor={htmlFor}>
        <span className="flex min-w-0 items-center">
          {mark && <span aria-hidden="true" className="mr-2 size-2 shrink-0" style={{ background: mark }} />}
          {label}
          {tip && <Tooltip text={tip} />}
        </span>
        {note && <span className="num ml-auto shrink-0 text-sm text-ink-3">{note}</span>}
        <span className={`num ${said !== undefined ? `shrink-0 text-xs ${tone === "warn" ? "font-medium text-warn" : "text-ink-3"}` : written.words ? "shrink-0 text-sm text-ink-3" : "sr-only"}`}>{said ?? pageWritten(display ?? String(value), locale)}</span>
      </label>
      {aside}
      <NumberField value={value} onCommit={onCommit} label={fieldLabel ?? label} range={range} rules={rules} disabled={disabled} settingKey={settingKey} describedBy={describedBy} changedTip={changedTip} testId={fieldTestId} unit={written.unit} />
    </div>
  );
}

/**
 * --- plate-redesign --- A slider row drawn by hand (one whose value is no setting of the panel's own `Slider`: a clip's length
 * with its lock, a batch's count, one number of one obstacle) in the same house row: the label and the field on one line, the
 * track under them. The track is `SliderTrack`'s, so its ids, names and test ids are what they were.
 */
export function SliderRow({ settingKey, fieldKey, mark, label, tip, name, fieldLabel, value, range, display, onChange, rules, disabled, top, id, testId, fieldTestId, valueText, plain = false, aside, note }: { settingKey: string; /** The field's own key (data-number-field), where it is not the track's. */ fieldKey?: string; /** A colour square before the label (a gate's colour). */ mark?: string; label: string; tip?: string; /** The track's name, where it is not the label. */ name?: string; fieldLabel?: string; value: number; range: { min: number; max: number; step: number }; display?: string; onChange: (v: number) => void; rules?: NumberRules; disabled?: boolean; top?: number; /** The track's id: the label then names the track. */ id?: string; testId?: string; fieldTestId?: string; valueText?: string; /** A plain track whatever Wide sliders says (the finder's, which has no wide part). */ plain?: boolean; aside?: ReactNode; /** A sign or a word that stands before the field and belongs to it ("≤", "±0.5s"). */ note?: string }) {
  const look = "w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";
  const locale = useLocale();
  return (
    <div className="space-y-0.5">
      <SliderHead label={label} tip={tip} htmlFor={id} value={value} range={range} display={display} onCommit={onChange} rules={rules ?? rulesForRange(range, settingKey)} disabled={disabled} settingKey={fieldKey ?? settingKey} mark={mark} fieldLabel={fieldLabel} fieldTestId={fieldTestId} aside={aside} note={note} />
      <div className="flex h-5 items-center">
        {plain ? (
          <input id={id} type="range" min={range.min} max={range.max} step={range.step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} aria-label={name ?? label} aria-valuetext={valueText && pageWritten(valueText, locale)} className={look} style={sliderStyle(value, range.min, range.max)} data-testid={testId} />
        ) : (
          <SliderTrack id={id} settingKey={settingKey} label={name ?? label} value={value} range={range} onChange={onChange} disabled={disabled} top={top} className={look} testId={testId} namedByLabel={!!id && !name} valueText={valueText} />
        )}
      </div>
    </div>
  );
}

/** --- low-findings-2 --- The range input of a logarithmic Slider (`log`): positions on the track, the setting's value in and out. */
function LogTrackInput({ log, label, value, valueText, onChange, disabled, beyond, describedBy }: { log: LogTrackSpec; label: string; value: number; valueText: string; onChange: (v: number) => void; disabled?: boolean; beyond: boolean; describedBy?: string }) {
  const locale = useLocale();
  const end = logTrackEnd(log);
  const pos = logTrackPosition(value, log);
  return (
    <span className={`relative flex w-full items-center ${beyond ? "rounded-md ring-1 ring-warn/40" : ""}`} data-beyond={beyond ? "1" : undefined}>
      <input
        type="range"
        min={0}
        max={end}
        step={1}
        value={pos}
        disabled={disabled}
        onChange={(e) => onChange(logTrackValue(Number(e.target.value), log))}
        className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        style={sliderStyle(pos, 0, end)}
        aria-label={label}
        aria-valuetext={pageWritten(valueText, locale)}
        aria-describedby={describedBy}
        data-log-track={end}
      />
    </span>
  );
}

/**
 * --- unlimited-sizes --- The track of a hand-written slider (one with its own label row): the wide track while Wide sliders
 * is on and the value has room past its comfort range (`useUnlimitedKey()`), the plain comfort track otherwise – the same
 * input the panel always drew, pinned at its end for a value beyond it. `top` ends the wide track of a count that is not a
 * setting (the clips of a batch).
 */
export function SliderTrack({ settingKey, label, value, range, onChange, disabled, top, className, id, testId, namedByLabel, valueText }: { settingKey: string; label: string; value: number; range: { min: number; max: number; step: number }; onChange: (v: number) => void; disabled?: boolean; top?: number; className?: string; id?: string; testId?: string; /** A `<label htmlFor={id}>` names the track: no aria-label of its own (as the hand-written input had none). */ namedByLabel?: boolean; /** --- review fix (unlimited-sizes) --- the value as shown beside the track ("25 %", "3.0 s"), said instead of the bare number */ valueText?: string }) {
  const wideKey = useUnlimitedKey(range, settingKey, top);
  const look = className ?? "w-full h-2 bg-surface-2 appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  const ariaLabel = namedByLabel ? undefined : label;
  const locale = useLocale();
  const said = valueText === undefined ? undefined : pageWritten(valueText, locale); // --- plate-redesign --- (as the row beside it writes it)
  if (wideKey) return <WideTrack id={id} settingKey={wideKey} label={ariaLabel} value={value} range={range} onChange={onChange} disabled={disabled} top={top} className={look} testId={testId} valueText={said ?? pageWritten(formatCompact(value), locale)} />;
  return <input id={id} type="range" min={range.min} max={range.max} step={range.step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className={look} style={sliderStyle(value, range.min, range.max)} aria-label={ariaLabel} aria-valuetext={said} data-testid={testId} />;
}

// --- plate-redesign --- The house switch, 36 x 20: an outlined track with the third ink's knob, the ink with the ground's
// knob when on. No ON / OFF word beside it. Drawn inside a role="switch" button (the panel's Toggle, Wide sliders, Slow motion).
export const switchButton = "group/sw inline-flex shrink-0 items-center rounded-full py-1 cursor-pointer [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:justify-end";
export function SwitchTrack({ on, onClass = "bg-ink", overridden = false }: { on: boolean; onClass?: string; overridden?: boolean }) {
  return (
    <span aria-hidden="true" className={`switch-track relative inline-flex h-5 w-9 items-center rounded-full border transition-colors duration-150 ${on ? `border-transparent ${onClass}` : "border-line-strong group-hover/sw:border-ink"}${overridden ? ` ${overriddenTrack}` : ""}`} data-overridden-track={overridden ? "" : undefined}>
      <span className={`switch-knob absolute left-[3px] h-3 w-3 rounded-full transition-transform duration-150 ${on ? "translate-x-4 bg-bg" : "bg-ink-3"}`} />
    </span>
  );
}

export function Toggle({
  t,
  labelKey,
  tipKey,
  value,
  onChange,
  onClass = "bg-ink",
  caseStyle = "upper",
}: {
  t: Translate;
  labelKey: string;
  tipKey?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  onClass?: string;
  caseStyle?: "upper" | "title";
}) {
  // --- review fix (ui-i18n) --- a switch named by its label (not "ON"/"OFF"); the tooltip stays outside the name
  const labelId = useId();
  const overridden = useContext(ControlOverride); // --- slow-motion --- (review fix) dimmed label and graphic, the note named
  return (
    <div className="flex min-h-10 items-center justify-between gap-3">
      <span className={`flex min-w-0 items-center text-md ${overridden ? "text-ink-3" : "text-ink-2"}`}>
        <span id={labelId}>{t(labelKey)}</span>
        {tipKey && <Tooltip text={t(tipKey)} />}
      </span>
      {/* --- site-redesign --- a track-and-knob switch (--- plate-redesign --- the house switch, SwitchTrack above) */}
      <button
        type="button"
        role="switch"
        onClick={() => onChange(!value)}
        aria-checked={value}
        aria-labelledby={labelId}
        aria-describedby={overridden?.describedBy}
        data-on={value ? "" : undefined}
        title={value ? t(caseStyle === "upper" ? "onText" : "onTextCase") : t(caseStyle === "upper" ? "offText" : "offTextCase")}
        className={switchButton}
      >
        {/* (the ON / OFF word stays in the markup, out of sight and out of the name: the switch says it, and its title) */}
        <span className="sr-only">
          <span aria-hidden="true">{value ? t(caseStyle === "upper" ? "onText" : "onTextCase") : t(caseStyle === "upper" ? "offText" : "offTextCase")}</span>
        </span>
        <SwitchTrack on={value} onClass={onClass} overridden={!!overridden} />
      </button>
    </div>
  );
}

/** --- plate-redesign --- A colour field: its hex and a small swatch, which opens the browser's own picker. Stands at the end of its row. */
export function ColorPicker({ value, onChange, label, disabled, hex = true }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean; /** Off where there is no room for the hex (a team's row, a ramp's stops). */ hex?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      {hex && (
        <span aria-hidden="true" className={`num text-sm text-ink-3 ${disabled ? "invisible" : ""}`}>
          {value.toLowerCase()}
        </span>
      )}
      <input
        type="color"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="size-8 shrink-0 cursor-pointer rounded-md border border-line-strong bg-transparent p-0.5 transition-colors duration-150 hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
      />
    </span>
  );
}

/** --- plate-redesign --- A colour setting's row: the label, what else stands on it (its Rainbow chip), the colour at the end. */
export function ColorRow({ label, tip, value, onChange, name, aside, open = true, disabled }: { label: string; tip?: string; value: string; onChange: (v: string) => void; /** The field's name, where it is not the label. */ name?: string; aside?: ReactNode; /** Off while something else colours it: the field goes, the row stays. */ open?: boolean; disabled?: boolean }) {
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
      <span className="flex min-w-0 items-center text-md text-ink-2">
        {label}
        {tip && <Tooltip text={tip} />}
      </span>
      <span className="ml-auto flex items-center gap-3">
        {aside}
        {open && <ColorPicker value={value} onChange={onChange} label={name ?? label} disabled={disabled} />}
      </span>
    </div>
  );
}

/** --- plate-redesign --- An on/off setting whose whole row is its button (aria-pressed, named by its words), drawn as the panel's switch rows. `disabled`: the run draws nothing for it now, so it is shown off (its setting stays as it is). */
export function SwitchRow({ label, tip, on, onToggle, disabled = false }: { label: string; tip?: string; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onToggle} disabled={disabled} aria-pressed={on} className="group/sw flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 text-left text-md text-ink-2 disabled:cursor-not-allowed disabled:text-ink-3">
      <span className="flex min-w-0 items-center">
        {label}
        {tip && <Tooltip text={tip} />}
      </span>
      <SwitchTrack on={on} />
    </button>
  );
}
