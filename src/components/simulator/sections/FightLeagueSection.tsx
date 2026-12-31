"use client";

import { useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import Tooltip from "../Tooltip";
import NumberField from "../NumberField";
import { Searchable, Slider, Toggle, selectClass, segBox, segCell, type Matcher, type Translate } from "../ControlPrimitives";
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { FL_ARENAS, FL_MATCHES, FL_RULES, FL_RANDOM, flPanelValue, type FlArena, type FlMatch } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_DIVISIONS, FL_PRESETS, customFightersVersion, fightersOf, subscribeCustomFighters } from "@/lib/physics/modes/fightLeagueRoster";
// --- fl-overhaul --- (Stage 2) the fighter picker, its random tokens and the list view behind a toggle
import FighterPicker from "./FighterPicker";
import { FL_LENGTHS, flKeyIdle, flMatchPatch, flPresetRowPatch, flRulesPatch, flSides, flSwapPatch } from "./fightLeaguePanel"; // --- fight-panel ---
import { useFightLength } from "../fightLeague/useFightLength";
import FightLeagueClipRow, { FIGHT_LEAGUE_CLIP_KEYS } from "./FightLeagueClipRow";
import { isHouseLook } from "@/lib/clipLook";
import { cx } from "@/components/ui/cx";
import { IconChevronDown, IconSwap } from "@/components/ui/icons";
import { flRandomToken, parseFlRandom } from "@/lib/physics/modes/fightLeague";
import { FL_CONFERENCE_IDS } from "@/lib/physics/modes/fightLeagueRoster";
// --- fl-overhaul --- (Stage 3) the spectacle's options
import { FL_ARENA_STYLES, FL_STAGES, FL_TAG_MODES, type FlArenaStyle, type FlStage, type FlTags } from "@/lib/physics/modes/fightLeague";
// --- fl-overhaul --- (Stage 4) the Sound group's options and the custom clip slots
import { FL_SOUND_OPTIONS, type FlSoundOption } from "@/lib/physics/modes/fightLeague";
import FlCustomSoundsPanel from "./FlCustomSoundsPanel";
// --- fl-overhaul --- (Stage 5) the shows (series, brackets, boss rushes), the preset gallery and slots E and F
import FightLeagueShowsSection, { FIGHT_LEAGUE_SHOW_KEYS } from "./FightLeagueShowsSection";
import { FIGHT_LEAGUE_MATCHUP_KEYS, FormatButtons, Matchups } from "./FightLeagueMatchups"; // --- fight-panel ---
import { flCurrentPreset, flPanelSlots } from "./fightLeaguePresetMatch";
// --- fl-overhaul --- (Stage 6) the tier list card
import FightLeagueCreatorSection, { FIGHT_LEAGUE_CREATOR_KEYS } from "./FightLeagueCreatorSection";
import { Overridden, SlowMotionOffNote } from "./UnlimitedSection"; // --- slow-motion ---

export interface FightLeagueSectionProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
  /** --- fight-panel --- The page records (the fight's length is not measured then), and whether no clip can be made now. */
  recording?: boolean;
  clipOff?: boolean;
}

/** Search keys of the Fight League block (added to SECTION_KEYS.ball in Controls.tsx so the search box finds them). */
export const FIGHT_LEAGUE_KEYS = ["flTitle", "flPreset", "flMatch", "flFighters", "flSameDivision", "flHp", "flTimeCap", "flArena", "flHud", "flHandicaps", "flSeek", "flSuddenDeath"];
// --- fl-overhaul --- (Stage 3) the Spectacle group's labels (the search finds them too)
FIGHT_LEAGUE_KEYS.push("flSpectacle", "flStage", "flArenaStyle", "flShake", "flSlowMo", "flImpact", "flDmgNumbers", "flPlates", "flTags");
const STAGE_LABELS: Record<FlStage, string> = { noir: "flStageNoir" /* --- fl-noir --- */, lilac: "flStageLilac", night: "flStageNight", theme: "flStageTheme" };
const ARENA_STYLE_LABELS: Record<FlArenaStyle, string> = { clean: "flArenaStyleClean", grid: "flArenaStyleGrid", division: "flArenaStyleDivision", neon: "flArenaStyleNeon" };
const TAG_LABELS: Record<FlTags, string> = { auto: "flTagsAuto", on: "flTagsOn", off: "flTagsOff" };
// --- fl-overhaul --- (Stage 4) the Sound group's labels and the clip panel (the search finds them too)
FIGHT_LEAGUE_KEYS.push("flSoundGroup", "flSound", "flAnnouncer", "flCustomSounds", "flClipPanel");
const SOUND_LABELS: Record<FlSoundOption, string> = { signature: "flSoundSignature", kinds: "flSoundKinds", legacy: "flSoundLegacy", struck: "flSoundStruck" /* --- heavy-rules --- */ };
/** The sets in the panel's order: the house look's own first. */
const SOUND_CHOICES: readonly FlSoundOption[] = ["struck", ...FL_SOUND_OPTIONS.filter((o) => o !== "struck")];
// --- fight-panel --- the native lists
FIGHT_LEAGUE_KEYS.push("flPickerList", "flRules", "flFightLength", ...FIGHT_LEAGUE_CLIP_KEYS, ...FIGHT_LEAGUE_MATCHUP_KEYS);
// (Stage 5) the shows' controls and the gallery (the search finds them too)
FIGHT_LEAGUE_KEYS.push(...FIGHT_LEAGUE_SHOW_KEYS);
// (Stage 6) the tier list
FIGHT_LEAGUE_KEYS.push(...FIGHT_LEAGUE_CREATOR_KEYS);
// --- end fl-overhaul ---

const SLOT_FIELDS = ["flFighterA", "flFighterB", "flFighterC", "flFighterD", "flFighterE", "flFighterF"] as const; // (--- fl-overhaul --- Stage 5: A–F)
const SLOT_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
const STATS = [
  { key: "Speed", labelKey: "flStatSpeed" },
  { key: "Damage", labelKey: "flStatDamage" },
  { key: "Attack", labelKey: "flStatAttack" },
  { key: "Cast", labelKey: "flStatCast" },
] as const;
type StatField = `fl${"Speed" | "Damage" | "Attack" | "Cast"}${(typeof SLOT_LETTERS)[number]}`;

const MATCH_LABELS: Record<FlMatch, string> = { "1v1": "flMatch1v1", "2v2": "flMatch2v2", ffa3: "flMatchFfa3", ffa4: "flMatchFfa4", "3v3": "flMatch3v3" /* --- fl-overhaul --- (Stage 5) */, bracket: "flMatchBracket", boss: "flMatchBoss" };
const ARENA_LABELS: Record<FlArena, string> = { square: "flArenaSquare", circle: "flArenaCircle" };

/** --- fight-panel --- The fighters: drawn cells, the two sides beside each other with the swap button between them, or – in a free-for-all, a bracket, a boss rush – two to a row. */
function FighterCells({ t, settings: s, update }: Pick<FightLeagueSectionProps, "t" | "settings" | "update">) {
  const slots = flPanelSlots(s.flMatch);
  const sides = flSides(s.flMatch);
  const cell = (i: number) => (
    <FighterPicker
      key={i}
      t={t}
      slot={i}
      value={s[SLOT_FIELDS[i]]}
      onChange={(value) => update({ [SLOT_FIELDS[i]]: value } as Partial<SimulatorSettings>)}
      small={slots > 2}
      note={s.flMatch === "boss" && i === 0 ? t("flBossSlot") : undefined}
      className={s.flMatch === "boss" && i === 0 ? "col-span-2" : "h-full"}
    />
  );
  return (
    <div className="space-y-2" data-testid="fl-fighters">
      <p className="flex items-center text-base font-semibold text-ink">
        {t("flFighters")}
        <Tooltip text={t("flFightersTip")} />
      </p>
      {sides ? (
        <div className="grid grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)] items-stretch">
          <div className="grid gap-2">{sides[0].map(cell)}</div>
          <button type="button" onClick={() => update(flSwapPatch(s))} aria-label={t("flSwap")} title={t("flSwap")} className="flex size-11 cursor-pointer items-center justify-center self-center rounded-md text-ink-2 hover:text-ink" data-testid="fl-swap">
            <IconSwap />
          </button>
          <div className="grid gap-2">{sides[1].map(cell)}</div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">{Array.from({ length: slots }, (_, i) => cell(i))}</div>
      )}
    </div>
  );
}

/** --- fight-panel --- A setting in one line: its name left, its value right (a native list, so a phone shows its own). */
function PanelRow({ id, label, tip, value, options, onChange, busy = false, fixed = false }: { id: string; label: string; tip: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void; busy?: boolean; fixed?: boolean }) {
  return (
    <div className="relative flex min-h-11 items-center justify-between gap-3 border-b border-line last:border-b-0">
      <span className="flex shrink-0 items-center">
        <label htmlFor={id} className="text-md text-ink-2">
          {label}
        </label>
        <Tooltip text={tip} />
      </span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-busy={busy || undefined} disabled={fixed} className="h-11 min-w-0 flex-1 cursor-pointer appearance-none disabled:cursor-default bg-transparent pr-6 text-right text-md text-ink [text-align-last:right]" data-testid={id}>
        {options.map(([v, word]) => (
          <option key={v} value={v}>
            {word}
          </option>
        ))}
      </select>
      <IconChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-0 text-ink-3" />
    </div>
  );
}

/** The preset whose fighters and match the settings hold (null: a custom matchup) – --- fl-overhaul --- (Stage 5) its series length, entrants and a rework's handicaps too. */
function currentPreset(s: SimulatorSettings): string | null {
  return flCurrentPreset(s)?.id ?? null;
}

/**
 * "Fight League" controls (feature fight-league), shown in the Mode row while Fight League is the mode (and in the Ball
 * section while the settings search is in use): a matchup preset, the match type (1v1, 2v2, a free-for-all of three or
 * four), the fighter of every slot – grouped by division, "random" picked by the seed – with its one-line description,
 * whether random slots stay in the first fighter's division, the HP, the time cap, the arena, the HUD and the per-slot
 * handicaps (speed, damage, attack speed and cast speed multipliers, uncapped number fields). The values live in
 * SimulatorSettings (URL keys `fl…`); Simulator.tsx forwards them to the engine (lib/physics/modes/fightLeague.ts) and
 * restarts the fight when one changes (the HUD switches live). Fighter, source and ability names are proper names: they
 * stay as they are in every language.
 */
export default function FightLeagueSection({ t, search, matches, settings: s, update, recording = false, clipOff = false }: FightLeagueSectionProps) {
  const fl = useTranslations("FightLeague");
  useSyncExternalStore(subscribeCustomFighters, customFightersVersion, () => 0); // --- custom-content --- the player's own fighters join the roster after start
  const scopeLabel = (value: string): string | null => {
    const scope = parseFlRandom(value);
    if (!scope || scope.kind === "any") return null;
    return scope.kind === "division" ? fl(`division_${scope.id}`) : fl(`conference_${scope.id}`);
  };
  const slots = flPanelSlots(s.flMatch); // (--- fl-overhaul --- Stage 5: a 3v3's six, a bracket's and a boss rush's six pinned slots)
  const preset = currentPreset(s);
  const applyPreset = (id: string) => {
    const p = FL_PRESETS.find((x) => x.id === id);
    if (!p) return;
    update(flPresetRowPatch(p, s)); // (--- fl-overhaul --- Stage 5: slots A–F, a series' length, entrants, a rework's handicaps)
  };
  // --- fl-overhaul --- (Stage 5) a boss rush's handicaps: slot A the boss's, slot B every challenger's
  const handicapSlots = s.flMatch === "boss" ? 2 : slots;
  const statValue = (stat: (typeof STATS)[number]["key"], slot: number) => s[`fl${stat}${SLOT_LETTERS[slot]}` as StatField];
  // --- fight-panel --- the fight's measured length among the ones to choose, and what the house look leaves out
  const [more, setMore] = useState(false);
  const house = isHouseLook(s);
  const idle = (key: string) => flKeyIdle(key, { house, rules: s.flRules, sound: s.flSound }); // (a switch the rules or the sounds leave no part in: its value stays)
  const length = useFightLength(s, update, recording);
  const measured = length.sec === null ? null : Math.round(length.sec);
  const lengths = measured !== null && length.fixed ? [measured] : measured === null ? [null, ...FL_LENGTHS] : [...new Set([measured, ...FL_LENGTHS])].sort((a, b) => a - b);
  return (
    <div className="space-y-4 pt-2" data-testid="fight-league-section">
      <Searchable search={search} matches={matches} labelKey="flFighters">
        <FighterCells t={t} settings={s} update={update} />
      </Searchable>
      <FightLeagueClipRow t={t} search={search} matches={matches} settings={s} update={update} off={clipOff || length.target !== null} />
      <Searchable search={search} matches={matches} labelKey="flFormat">
        <FormatButtons t={t} settings={s} update={update} />
      </Searchable>
      <Matchups t={t} search={search} matches={matches} settings={s} update={update} />
      <div className={cx(!search && "border-t border-line")}>
        <Searchable search={search} matches={matches} labelKey="flSound">
          <PanelRow id="fl-sound-set" label={t("flSoundGroup")} tip={t("flSoundTip")} value={s.flSound} onChange={(v) => update({ flSound: v as FlSoundOption })} options={SOUND_CHOICES.map((o) => [o, t(SOUND_LABELS[o])])} />
        </Searchable>
        <Searchable search={search} matches={matches} labelKey="flFightLength">
          <PanelRow
            id="fl-length"
            label={t("flFightLength")}
            tip={t("flFightLengthTip")}
            value={String(length.target ?? measured ?? "")}
            onChange={(v) => length.paceTo(Number(v))}
            options={lengths.map((sec) => [String(sec ?? ""), sec === null ? "…" : t("flAboutSec", { sec })])}
            busy={length.busy}
            fixed={length.fixed}
          />
        </Searchable>
        <Searchable search={search} matches={matches} labelKey="flArena">
          <PanelRow id="fl-arena" label={t("flArena")} tip={t("flArenaTip")} value={s.flArena} onChange={(v) => update({ flArena: v as FlArena })} options={FL_ARENAS.map((a) => [a, t(ARENA_LABELS[a])])} />
        </Searchable>
        {/* --- fight-panel --- every other setting, folded away (the search shows them as they are) */}
        {!search && (
          <button type="button" aria-expanded={more} aria-controls="fl-more-body" onClick={() => setMore(!more)} className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-left text-md text-ink-2 hover:text-ink" data-testid="fl-more">
            {t("flMore")}
            <IconChevronDown size={16} aria-hidden="true" className={cx("shrink-0 text-ink-3 transition-transform duration-150", more && "rotate-180")} />
          </button>
        )}
        <div id="fl-more-body" hidden={!search && !more} className={cx("space-y-3", search ? "pt-3" : "border-t border-line pt-3")}>
          <Searchable search={search} matches={matches} labelKey="flRules">
            <div className="space-y-2">
              <p className="flex items-center text-md text-ink-2">
                {t("flRules")}
                <Tooltip text={t("flRulesTip")} />
              </p>
              <div className={`${segBox} grid grid-cols-2`} role="group" aria-label={t("flRules")}>
                {FL_RULES.map((rules) => (
                  <button type="button" key={rules} onClick={() => rules !== s.flRules && update(flRulesPatch(rules, s))} aria-pressed={s.flRules === rules} className={segCell(s.flRules === rules)} data-testid={`fl-rules-${rules}`}>
                    {t(rules === "heavy" ? "flRulesHeavy" : "flRulesClassic")}
                  </button>
                ))}
              </div>
            </div>
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flMatch">
            <div className="space-y-2">
              <label className="flex items-center text-md text-ink-2">
                {t("flMatch")}
                <Tooltip text={t("flMatchTip")} />
              </label>
              <div className={`${segBox} grid grid-cols-4`} role="group" aria-label={t("flMatch")}>
                {FL_MATCHES.map((m) => (
                  <button type="button" key={m} onClick={() => update(flMatchPatch(m, s))} aria-pressed={s.flMatch === m} className={segCell(s.flMatch === m)} data-testid={`fl-match-${m}`}>
                    {t(MATCH_LABELS[m])}
                  </button>
                ))}
              </div>
            </div>
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flPreset">
            <div className="space-y-1.5">
              <label className="flex items-center text-md text-ink-2" htmlFor="fl-preset">
                {t("flPreset")}
                <Tooltip text={t("flPresetTip")} />
              </label>
              <select id="fl-preset" value={preset ?? ""} onChange={(e) => applyPreset(e.target.value)} className={`${selectClass} text-sm`} data-testid="fl-preset">
                {preset === null && <option value="">{t("flPresetCustom")}</option>}
                {FL_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </Searchable>
          {/* --- fl-overhaul --- (Stage 5) the shows' settings: a series, a bracket, a boss rush; the win chance */}
          <FightLeagueShowsSection t={t} search={search} matches={matches} settings={s} update={update} lengthSec={length.busy ? null : length.sec} />
          <Searchable search={search} matches={matches} labelKey="flPickerList">
            <div className="space-y-3">
              {/* --- fight-panel --- the same fighters as native lists, with what each one is and does: its sentence, ability and role */}
              <p className="text-md font-medium text-ink">{t("flPickerList")}</p>
              {(s.flMatch === "bracket" || s.flMatch === "boss") && (
                <p className="text-xs text-ink-3 leading-relaxed" data-testid="fl-pinned-hint">
                  {t(s.flMatch === "boss" ? "flBossPinnedHint" : "flPinnedHint")}
                </p>
              )}
              {Array.from({ length: slots }, (_, i) => {
                const field = SLOT_FIELDS[i];
                const id = s[field];
                const row = FL_BY_ID.get(id);
                const team = s.flMatch === "2v2" ? (i < 2 ? "A+B" : "C+D") : s.flMatch === "3v3" ? (i < 3 ? "A+B+C" : "D+E+F") /* --- fl-overhaul --- (Stage 5) */ : null;
                const scope = scopeLabel(id);
                const set = (value: string) => update({ [field]: value } as Partial<SimulatorSettings>);
                return (
                  <div key={field} className="space-y-1">
                    <label className="flex items-center text-md text-ink-2" htmlFor={`fl-fighter-list-${i}`}>
                      {t("flFighterN", { slot: SLOT_LETTERS[i] })}
                      {team && <span className="ml-1 text-xs text-ink-3">· {t("flTeamOf", { team })}</span>}
                      {s.flMatch === "boss" && i === 0 && <span className="ml-1 text-xs text-ink-3">· {t("flBossSlot")}</span>}
                    </label>
                    <select id={`fl-fighter-list-${i}`} value={id} onChange={(e) => set(e.target.value)} className={`${selectClass} text-sm`} data-testid={`fl-fighter-list-${SLOT_LETTERS[i]}`}>
                      <option value={FL_RANDOM}>{t("flRandom")}</option>
                      <optgroup label={t("flPickerGenres")}>
                        {FL_CONFERENCE_IDS.map((c) => (
                          <option key={c} value={flRandomToken(c)}>
                            {t("flPickerRandomConference", { conference: fl(`conference_${c}`) })}
                          </option>
                        ))}
                      </optgroup>
                      {FL_DIVISIONS.map((division) => (
                        <optgroup key={division} label={fl(`division_${division}`)}>
                          {division !== "wildcard" && <option value={flRandomToken(division)}>{t("flPickerRandomDivision", { division: fl(`division_${division}`) })}</option>}
                          {fightersOf(division).map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className="text-xs text-ink-3 leading-relaxed" data-testid={`fl-fighter-desc-${SLOT_LETTERS[i]}`}>
                      {row ? (row.custom ? row.description : fl(`fighter_${row.id}`)) : scope ? t("flRandomHintScope", { group: scope }) : t(s.flSameDivision ? "flRandomHintDivision" : "flRandomHint")}
                      {row && <span className="block text-ink-2">{t("flAbility", { name: row.ability.name })}</span>}
                      {row && (
                        <span className="block text-ink-2" data-testid={`fl-fighter-role-${SLOT_LETTERS[i]}`}>
                          {t("flRole", { role: fl(`role_${row.role}`) })}
                        </span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flSameDivision">
            <Toggle t={t} labelKey="flSameDivision" tipKey="flSameDivisionTip" value={s.flSameDivision} onChange={(v) => update({ flSameDivision: v })} caseStyle="title" />
          </Searchable>
          {/* --- fl-overhaul --- the panel commits the value the fight runs (and the link carries): HP whole, the cap to a tenth */}
          <Slider t={t} search={search} matches={matches} labelKey="flHp" tipKey="flHpTip" value={s.flHp} range={RANGES.flHp} onChange={(v) => update({ flHp: flPanelValue("flHp", v) })} display={String(s.flHp)} />
          <Slider t={t} search={search} matches={matches} labelKey="flTimeCap" tipKey="flTimeCapTip" value={s.flTimeCap} range={RANGES.flTimeCap} onChange={(v) => update({ flTimeCap: flPanelValue("flTimeCap", v) })} display={s.flTimeCap > 0 ? `${s.flTimeCap}s` : t("flTimeCapOff")} />
          {/* --- fl-overhaul --- sudden death at the cap, and the intent steering's turn rate (0: the bounce look) */}
          <Searchable search={search} matches={matches} labelKey="flSuddenDeath">
            <Toggle t={t} labelKey="flSuddenDeath" tipKey="flSuddenDeathTip" value={s.flSuddenDeath} onChange={(v) => update({ flSuddenDeath: v })} caseStyle="title" />
          </Searchable>
          <Slider t={t} search={search} matches={matches} labelKey="flSeek" tipKey="flSeekTip" value={s.flSeek} range={RANGES.flSeek} onChange={(v) => update({ flSeek: flPanelValue("flSeek", v) })} display={s.flSeek > 0 ? s.flSeek.toFixed(2) : t("flSeekOff")} />
          <Searchable search={search} matches={matches} labelKey="flHud">
            <Toggle t={t} labelKey="flHud" tipKey="flHudTip" value={s.flHud} onChange={(v) => update({ flHud: v })} caseStyle="title" />
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flHandicaps">
            <div className="space-y-2" data-testid="fl-handicaps">
              <label className="flex items-center text-md text-ink-2">
                {t("flHandicaps")}
                <Tooltip text={t("flHandicapsTip")} />
              </label>
              <div className="grid gap-1.5 text-xs" style={{ gridTemplateColumns: `minmax(4.5rem, auto) repeat(${handicapSlots}, minmax(0, 1fr))` }}>
                <span />
                {Array.from({ length: handicapSlots }, (_, i) => (
                  <span key={i} className="text-center text-sm text-ink-3">
                    {SLOT_LETTERS[i]}
                  </span>
                ))}
                {STATS.map((stat) => (
                  <div key={stat.key} className="contents">
                    <span className="self-center text-ink-2">{t(stat.labelKey)}</span>
                    {Array.from({ length: handicapSlots }, (_, i) => {
                      const key = `fl${stat.key}${SLOT_LETTERS[i]}` as StatField;
                      return <NumberField key={key} value={statValue(stat.key, i)} onCommit={(v) => update({ [key]: flPanelValue(key, v) } as Partial<SimulatorSettings>)} label={`${t(stat.labelKey)} ${SLOT_LETTERS[i]}`} range={RANGES[key]} rules={{ min: RANGES[key].min }} settingKey={key} className="w-full" />;
                    })}
                  </div>
                ))}
              </div>
            </div>
          </Searchable>
          {/* --- fl-overhaul --- (Stage 3) the Spectacle: how the fight looks, never what happens in it (each applies live) */}
          <Searchable search={search} matches={matches} labelKey="flSpectacle">
            <p className="pt-2 text-sm font-medium text-ink-3" data-testid="fl-spectacle">
              {t("flSpectacle")}
              <Tooltip text={t("flSpectacleTip")} />
            </p>
          </Searchable>
          {!idle("flSlowMo") && (
            <Searchable search={search} matches={matches} labelKey="flSlowMo">
              {/* --- slow-motion --- (the finale plays only while the master switch is on too: off, the card comes at once, and the
                  note says so: --- review fix --- not "plays in real time", since none of the finale plays) */}
              <Overridden on={s.flSlowMo && !s.slowMotion} note={<SlowMotionOffNote settings={s} testId="fl-slow-motion-off" messageKey="koOffNote" />}>
                <Toggle t={t} labelKey="flSlowMo" tipKey="flSlowMoTip" value={s.flSlowMo} onChange={(v) => update({ flSlowMo: v })} caseStyle="title" />
              </Overridden>
            </Searchable>
          )}
          <Searchable search={search} matches={matches} labelKey="flImpact">
            <Toggle t={t} labelKey="flImpact" tipKey="flImpactTip" value={s.flImpact} onChange={(v) => update({ flImpact: v })} caseStyle="title" />
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flDmgNumbers">
            <Toggle t={t} labelKey="flDmgNumbers" tipKey="flDmgNumbersTip" value={s.flDmgNumbers} onChange={(v) => update({ flDmgNumbers: v })} caseStyle="title" />
          </Searchable>
          <Searchable search={search} matches={matches} labelKey="flTags">
            <div className="space-y-2">
              <label className="flex items-center text-md text-ink-2">
                {t("flTags")}
                <Tooltip text={t("flTagsTip")} />
              </label>
              <div className={`${segBox} grid grid-cols-3`} role="group" aria-label={t("flTags")}>
                {FL_TAG_MODES.map((m) => (
                  <button type="button" key={m} onClick={() => update({ flTags: m })} aria-pressed={s.flTags === m} className={segCell(s.flTags === m)} data-testid={`fl-tags-${m}`}>
                    {t(TAG_LABELS[m])}
                  </button>
                ))}
              </div>
            </div>
          </Searchable>
          {/* --- fight-panel --- the house look draws none of these four (nor the win chances): out of the way while it is on */}
          {!house && (
            <>
              <Searchable search={search} matches={matches} labelKey="flStage">
                <div className="space-y-2">
                  <label className="flex items-center text-md text-ink-2">
                    {t("flStage")}
                    <Tooltip text={t("flStageTip")} />
                  </label>
                  <div className={`${segBox} grid grid-cols-4`} role="group" aria-label={t("flStage")}>
                    {FL_STAGES.map((st) => (
                      <button type="button" key={st} onClick={() => update({ flStage: st })} aria-pressed={s.flStage === st} className={segCell(s.flStage === st)} data-testid={`fl-stage-${st}`}>
                        {t(STAGE_LABELS[st])}
                      </button>
                    ))}
                  </div>
                </div>
              </Searchable>
              <Searchable search={search} matches={matches} labelKey="flArenaStyle">
                <div className="space-y-2">
                  <label className="flex items-center text-md text-ink-2">
                    {t("flArenaStyle")}
                    <Tooltip text={t("flArenaStyleTip")} />
                  </label>
                  <div className={`${segBox} grid grid-cols-2`} role="group" aria-label={t("flArenaStyle")}>
                    {FL_ARENA_STYLES.map((st) => (
                      <button type="button" key={st} onClick={() => update({ flArenaStyle: st })} aria-pressed={s.flArenaStyle === st} className={segCell(s.flArenaStyle === st)} data-testid={`fl-arena-style-${st}`}>
                        {t(ARENA_STYLE_LABELS[st])}
                      </button>
                    ))}
                  </div>
                </div>
              </Searchable>
              <Slider t={t} search={search} matches={matches} labelKey="flShake" tipKey="flShakeTip" value={s.flShake} range={RANGES.flShake} onChange={(v) => update({ flShake: flPanelValue("flShake", v) })} display={s.flShake.toFixed(2)} />
              <Searchable search={search} matches={matches} labelKey="flPlates">
                <Toggle t={t} labelKey="flPlates" tipKey="flPlatesTip" value={s.flPlates} onChange={(v) => update({ flPlates: v })} caseStyle="title" />
              </Searchable>
            </>
          )}
          {/* --- end fl-overhaul --- */}
          {/* --- fl-overhaul --- (Stage 4) the Sound: how the fight sounds (each applies live, never a restart) */}
          <Searchable search={search} matches={matches} labelKey="flSoundGroup">
            <p className="pt-2 text-sm font-medium text-ink-3" data-testid="fl-sound">
              {t("flSoundGroup")}
              <Tooltip text={t("flSoundGroupTip")} />
            </p>
          </Searchable>
          {!idle("flAnnouncer") && (
            <Searchable search={search} matches={matches} labelKey="flAnnouncer">
              <Toggle t={t} labelKey="flAnnouncer" tipKey="flAnnouncerTip" value={s.flAnnouncer} onChange={(v) => update({ flAnnouncer: v })} caseStyle="title" />
            </Searchable>
          )}
          <Searchable search={search} matches={matches} labelKey="flCustomSounds">
            <Toggle t={t} labelKey="flCustomSounds" tipKey="flCustomSoundsTip" value={s.flCustomSounds} onChange={(v) => update({ flCustomSounds: v })} caseStyle="title" />
          </Searchable>
          {/* --- fl-overhaul --- (Stage 4) the chosen fighters' custom clip slots */}
          <Searchable search={search} matches={matches} labelKey="flClipPanel">
            <FlCustomSoundsPanel t={t} fighterIds={SLOT_FIELDS.slice(0, slots).map((f) => s[f])} enabled={s.flCustomSounds} />
          </Searchable>
          <FightLeagueCreatorSection t={t} search={search} matches={matches} />
          {/* --- end fl-overhaul --- */}
        </div>
      </div>
    </div>
  );
}
