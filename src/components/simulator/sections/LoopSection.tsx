"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import Tooltip from "../Tooltip";
import { Searchable, Toggle, rowBtn /* --- second-opening --- */, type Matcher, type Translate } from "../ControlPrimitives";
import { openingTitle, otherOpeningOf } from "@/lib/clipQuestion"; // --- second-opening ---
import type { SimulatorSettings } from "@/lib/settings";
import { LOOP_HUD_TEXT_MAX, clipHookPatch, showsClipHook } from "@/lib/loop/loopSettings";
import { isHouseLook } from "@/lib/clipLook"; // --- plate-redesign ---

/*
 * --- loop-foundation --- The Recording section's loop controls: "Export whole loops" (a looping run – Grow's fill and loop – is
 * recorded, fast-exported and batch-rendered as a whole number of its cycles, so the clip loops without a seam) and the loop HUD
 * (a bold lowercase title, a grey subtitle and one amber counter drawn into the frame; empty fields use the mode's own words).
 * --- plate-redesign --- In the house look the loop HUD's words are the clip's question at the top left, which the start look
 * says without the loop HUD (`clipHook`), so there the panel has one switch for it, by its name: on whenever the clip shows it,
 * whoever asked for it, and off takes both away. The field under it holds the mode's question until the visitor types one.
 * --- second-opening --- Another line, under that field, writes the mode's second opening line into it (`ClipHooksAlt`), and pressed
 * again empties it to the mode's own question. It shows only where the clip draws a question.
 */

export interface LoopSectionProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
  /** --- fight-question --- The question the run on the stage asks by itself: a fight's names its fighters (the others': the mode's message). */
  ownQuestion?: string;
}

/** --- plate-redesign --- The question's own rows, shown in the house look in the place of the loop HUD's three. */
export const CLIP_HOOK_KEYS = ["clipHook", "clipHookTitle", "clipHookLine"];
export const LOOP_HUD_KEYS = ["loopHud", "loopHudTitle", "loopHudSubtitle"];

/** Search keys of the controls rendered here (added to SECTION_KEYS.recording in Controls.tsx). */
export const LOOP_KEYS = ["exportWholeLoops", "loopHud", "loopHudTitle", "loopHudSubtitle", ...CLIP_HOOK_KEYS];

export default function LoopSection({ t, search, matches, settings: s, update, ownQuestion }: LoopSectionProps) {
  const titleId = useId();
  const subtitleId = useId();
  // --- plate-redesign ---
  const hooks = useTranslations("ClipHooks");
  const house = isHouseLook(s);
  const [switchKey, titleKey, lineKey] = house ? CLIP_HOOK_KEYS : LOOP_HUD_KEYS;
  const shown = house ? showsClipHook(s) : s.loopHud;
  const first = (s.mode === "fightLeague" && ownQuestion) || (hooks.has(s.mode) ? hooks(s.mode) : ""); // --- fight-question ---
  const own = house && hooks.has(s.mode) && (s.mode !== "illusion" || s.ilType === "lines" || s.ilType === "whitespace") ? first : t("loopHudPlaceholder"); // (Circle Illusion's other two types have questions of their own)
  // --- end plate-redesign ---
  // --- second-opening ---
  const alts = useTranslations("ClipHooksAlt");
  const lines = { first, alt: alts.has(s.mode) ? alts(s.mode) : "" };
  const other = otherOpeningOf(s, lines);
  // --- end second-opening ---
  return (
    <div className="space-y-3" data-testid="loop-section" data-whole-loops={s.exportWholeLoops ? "1" : "0"} data-loop-hud={s.loopHud ? "1" : "0"}>
      <Searchable search={search} matches={matches} labelKey="exportWholeLoops">
        <Toggle t={t} labelKey="exportWholeLoops" tipKey="exportWholeLoopsTip" value={s.exportWholeLoops} onChange={(v) => update({ exportWholeLoops: v })} />
      </Searchable>
      <Searchable search={search} matches={matches} labelKey={switchKey}>
        <Toggle t={t} labelKey={switchKey} tipKey={`${switchKey}Tip`} value={shown} onChange={(v) => update(house ? clipHookPatch(v) : { loopHud: v })} />
      </Searchable>
      {(shown || !!search) &&
        ([
          [titleKey, titleId, s.loopHudTitle, (v: string) => update({ loopHudTitle: v }), own, "loopHudTitle"],
          [lineKey, subtitleId, s.loopHudSubtitle, (v: string) => update({ loopHudSubtitle: v }), house ? "" : own, "loopHudSubtitle"],
        ] as const).map(([key, id, value, set, placeholder, testId]) => (
          <Searchable key={key} search={search} matches={matches} labelKey={key}>
            <div className="space-y-1.5">
              <label htmlFor={id} className="text-md text-ink-2 flex items-center">
                {t(key)}
                <Tooltip text={t(`${key}Tip`)} />
              </label>
              <input
                id={id}
                type="text"
                value={value}
                onChange={(e) => set(e.target.value)}
                placeholder={placeholder}
                maxLength={LOOP_HUD_TEXT_MAX}
                className="w-full px-3 py-2 bg-transparent text-ink rounded border border-line-strong hover:border-ink focus:border-ink placeholder:text-ink-3 text-sm"
                data-testid={testId}
              />
              {/* --- second-opening --- */}
              {key === "clipHookTitle" && other && (
                <button type="button" onClick={() => update({ loopHudTitle: openingTitle(s, lines, other) })} className={rowBtn} data-testid="clip-hook-other">
                  {t("clipHookOther")}
                </button>
              )}
            </div>
          </Searchable>
        ))}
    </div>
  );
}
