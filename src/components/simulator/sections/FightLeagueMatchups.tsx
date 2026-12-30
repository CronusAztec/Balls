"use client";

import { useState } from "react";
import { cx } from "@/components/ui/cx";
import { IconChevronDown } from "@/components/ui/icons";
import { Searchable, chipBtn, segBox, segCell, type Matcher, type Translate } from "../ControlPrimitives";
import type { SimulatorSettings } from "@/lib/settings";
import { FL_BY_ID, FL_PRESETS, FL_PRESET_FORMATS, type FlPresetFormat } from "@/lib/physics/modes/fightLeagueRoster";
import { FighterStill } from "./FighterPicker";
import { FL_FORMATS, FL_MATCHUPS, flCardName, flFormatOf, flFormatPatch, flHoldsMatchup, flMatchupPatch, flPresetRowPatch } from "./fightLeaguePanel";
import { flCurrentPreset } from "./fightLeaguePresetMatch";

/*
 * --- fight-panel --- What meets whom in the Fight League block:
 *
 *  - the four formats (fl-format-<format>): a press writes the whole row of ./fightLeaguePanel.ts, match, matches to win,
 *    health and ball size;
 *  - the nine matchups (fl-matchup-<a>-<b>), each two drawn fighters who face each other;
 *  - "See all" (fl-see-all) puts the preset gallery in their place: format chips (all, duel, series, team, free-for-all,
 *    bracket, boss rush, rework: fl-preset-format-<format>) over its 76 cards (fl-preset-card-<id>).
 */

/** Search keys of the block (FIGHT_LEAGUE_KEYS adds them). */
export const FIGHT_LEAGUE_MATCHUP_KEYS = ["flSurprise", "flFormat", "flMatchups", "flPresetGallery"];

interface Props {
  t: Translate;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
}

export const panelHeading = "text-base font-semibold text-ink";

export function FormatButtons({ t, settings: s, update }: Props) {
  const on = flFormatOf(s);
  return (
    <div className="space-y-2">
      <p className={panelHeading}>{t("flFormat")}</p>
      <div className={cx(segBox, "flex")} role="group" aria-label={t("flFormat")}>
        {FL_FORMATS.map((f) => (
          <button type="button" key={f} onClick={() => update(flFormatPatch(f, s))} aria-pressed={on === f} className={cx(segCell(on === f), "min-h-11 flex-auto leading-tight sm:max-lg:text-sm")} data-testid={`fl-format-${f}`}>
            {t(`flPresetFormat_${f}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A matchup's card: its fighters drawn – two face each other, more stand in rows – over their names or the preset's label. */
function MatchupCard({ ids, label, names, on, onPick, testId }: { ids: readonly string[]; label: string; names: readonly string[]; on: boolean; onPick: () => void; testId: string }) {
  const duel = ids.length === 2;
  const across = duel ? "w-full max-w-32 grid-cols-2" : ids.length === 4 ? "w-3/4 max-w-24 grid-cols-2" : ids.length < 3 ? "w-1/2 max-w-16 grid-cols-1" : "w-full max-w-32 grid-cols-3";
  return (
    <button type="button" onClick={onPick} aria-pressed={on} aria-label={label} title={label} className={cx("flex min-w-0 cursor-pointer flex-col items-center justify-between gap-1 rounded-md border bg-bg px-1 pt-1 pb-2 text-center text-xs leading-snug text-ink transition-colors duration-150", on ? "border-ink" : "border-line hover:border-line-strong")} data-testid={testId}>
      <span className={cx("my-auto grid items-center", across)}>
        {ids.map((id, i) => (
          <FighterStill key={`${id}-${i}`} row={FL_BY_ID.get(id) ?? null} size={64} fluid flip={duel && i === 1} />
        ))}
      </span>
      <span className="line-clamp-4 max-w-full [overflow-wrap:anywhere]">
        {names.map((name, i) => (
          <span key={i} className="block">
            {name}
          </span>
        ))}
      </span>
    </button>
  );
}

const nameOf = (id: string) => {
  const row = FL_BY_ID.get(id);
  return row ? flCardName(row) : id;
};

export function Matchups({ t, search, matches, settings: s, update }: Props & { search: string; matches: Matcher }) {
  const [all, setAll] = useState(false);
  const [format, setFormat] = useState<FlPresetFormat | "all">("all");
  const open = search ? matches("flPresetGallery") : all;
  const current = flCurrentPreset(s);
  const gallery = (
    <div className="space-y-2" data-testid="fl-preset-gallery">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("flPresetGallery")}>
        {(["all", ...FL_PRESET_FORMATS] as const).map((f) => (
          <button type="button" key={f} onClick={() => setFormat(f)} aria-pressed={format === f} className={cx(chipBtn(format === f), "[@media(pointer:coarse)]:min-h-11")} data-testid={`fl-preset-format-${f}`}>
            {t(`flPresetFormat_${f}`)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:max-lg:grid-cols-6" data-testid="fl-preset-cards">
        {FL_PRESETS.filter((p) => format === "all" || p.format === format).map((p) => (
          <MatchupCard key={p.id} ids={p.fighters} label={p.label} names={p.format === "duel" ? p.fighters.map(nameOf) : [p.label]} on={current?.id === p.id} onPick={() => update(flPresetRowPatch(p, s))} testId={`fl-preset-card-${p.id}`} />
        ))}
      </div>
    </div>
  );
  return (
    <Searchable search={search} matches={matches} labelKey={open ? "flPresetGallery" : "flMatchups"}>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className={panelHeading}>{t("flMatchups")}</p>
          {!search && (
            <button type="button" onClick={() => setAll(!all)} aria-expanded={all} title={t("flPresetGalleryTip")} className="-my-2 inline-flex min-h-9 cursor-pointer items-center gap-1 text-sm text-ink-2 hover:text-ink [@media(pointer:coarse)]:min-h-11" data-testid="fl-see-all">
              {t("flSeeAll")}
              <IconChevronDown size={16} aria-hidden="true" className={cx("text-ink-3 transition-transform duration-150", all && "rotate-180")} />
            </button>
          )}
        </div>
        {open ? (
          gallery
        ) : (
          <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("flMatchups")}>
            {FL_MATCHUPS.map((pair) => (
              <MatchupCard key={pair.join("-")} ids={pair} label={pair.map((id) => FL_BY_ID.get(id)?.name ?? id).join(" vs ")} names={pair.map(nameOf)} on={flHoldsMatchup(pair, s)} onPick={() => update(flMatchupPatch(pair, s))} testId={`fl-matchup-${pair.join("-")}`} />
            ))}
          </div>
        )}
      </div>
    </Searchable>
  );
}
