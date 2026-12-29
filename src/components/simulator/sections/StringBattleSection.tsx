"use client";

import { useTranslations } from "next-intl";
import Tooltip from "../Tooltip";
import { Searchable, Slider, Toggle, segBox, segCell, type Matcher, type Translate } from "../ControlPrimitives";
import { houseSideNames } from "../sideHouse"; // --- plate-redesign ---
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { SB_PALETTE, SB_RULES, SB_STYLES, type SbRule, type SbStyle } from "@/lib/physics/modes/stringBattle";
import StringCircleSection, { STRING_CIRCLE_KEYS } from "./StringCircleSection"; // --- string-circle ---
import { SB_LIFE_RULES, type SbLife } from "@/lib/physics/modes/stringDuel"; // --- string-battle-alive ---
import { SlowMotionOffNote } from "./UnlimitedSection"; // --- slow-motion ---

export interface StringBattleSectionProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
}

/** Search keys of the controls rendered here (added to SECTION_KEYS.ball in Controls.tsx so the search box finds them). */
export const STRING_BATTLE_KEYS = ["sbRule", "sbStyle", "sbBalls", "sbLives", "sbMaxStrings", "sbDuration", "sbFinaleSpeed", "sbWobble", "sbBadge", "sbHud", ...STRING_CIRCLE_KEYS /* --- string-circle --- */, "sbLife", "sbDuel" /* --- string-battle-alive --- */];

const RULE_OPTIONS: Record<SbRule, { labelKey: string; hintKey: string }> = {
  cut: { labelKey: "sbRuleCut", hintKey: "sbHintCut" },
  touch: { labelKey: "sbRuleTouch", hintKey: "sbHintTouch" },
  collide: { labelKey: "sbRuleCollide", hintKey: "sbHintCollide" },
};

// --- string-battle-alive --- the life rule's options, and the combat rule's hints under the strings rule (no lives: threads)
const LIFE_OPTIONS: Record<SbLife, { labelKey: string; hintKey: string }> = {
  strings: { labelKey: "sbLifeStrings", hintKey: "sbLifeHintStrings" },
  lives: { labelKey: "sbLifeLives", hintKey: "sbLifeHintLives" },
};
const RULE_STRINGS_HINTS: Record<SbRule, string> = { cut: "sbHintCutStrings", touch: "sbHintTouchStrings", collide: "sbHintCollideStrings" };

const STYLE_OPTIONS: Record<SbStyle, { labelKey: string; hintKey: string }> = {
  web: { labelKey: "sbStyleWeb", hintKey: "sbHintWeb" },
  neon: { labelKey: "sbStyleNeon", hintKey: "sbHintNeon" },
  circle: { labelKey: "sbStyleCircle", hintKey: "sbHintCircle" }, // --- string-circle ---
};


/**
 * "String Battle" controls (feature odd-string-battle), shown in the Mode row while the mode is active (and in the Ball
 * section while the settings search is in use): the combat rule (cut / touch / collide), the style (web / neon), the
 * balls, their lives and threads, the clip limit, the finale's top speed, the neon ring's wobble, the warning badge and
 * the HUD. The values live in SimulatorSettings; Simulator.tsx forwards them to the engine (see
 * lib/physics/modes/stringBattle.ts) and restarts the battle when a rule of the fight changes (the style, wobble, badge
 * and HUD follow live). A team roster (Teams & Scoreboard) gives the first balls its colours and names.
 */
export default function StringBattleSection({ t, search, matches, settings: s, update }: StringBattleSectionProps) {
  const sides = houseSideNames(s, 8, useTranslations("Simulator")("canvasHouseSideNames")); // --- plate-redesign --- (the clip's own names)
  const all = !!search;
  const rosterBalls = Math.min(s.teams.length, s.sbBalls);
  // --- string-circle --- the circle style always cuts, keeps its own fans and draws no warning badge: those controls are the other styles'
  const circle = s.sbStyle === "circle";
  const strings = s.sbLife !== "lives"; // --- string-battle-alive --- (a ball lives while a thread holds: no lives to set)
  return (
    <div className="space-y-3 pt-2" data-testid="string-battle-section">
      {!search && <p className="text-xs text-ink-3 leading-relaxed">{t("sbDesc")}</p>}
      {/* --- string-battle-alive --- the life rule: the strings (default) or the counted lives */}
      <Searchable search={search} matches={matches} labelKey="sbLife">
        <div className="space-y-2">
          <label className="flex items-center text-md text-ink-2">
            {t("sbLife")}
            <Tooltip text={t("sbLifeTip")} />
          </label>
          <div className={`${segBox} grid grid-cols-2`} role="group" aria-label={t("sbLife")} data-testid="string-battle-life">
            {SB_LIFE_RULES.map((id) => (
              <button type="button" key={id} onClick={() => update({ sbLife: id })} aria-pressed={s.sbLife === id} className={segCell(s.sbLife === id)} data-life={id}>
                {t(LIFE_OPTIONS[id].labelKey)}
              </button>
            ))}
          </div>
          {!search && (
            <p className="text-xs text-ink-3 leading-relaxed" data-testid="string-battle-life-hint">
              {t(LIFE_OPTIONS[strings ? "strings" : "lives"].hintKey)}
            </p>
          )}
        </div>
      </Searchable>
      {(!circle || all) && (
      <Searchable search={search} matches={matches} labelKey="sbRule">
        <div className="space-y-2">
          <label className="flex items-center text-md text-ink-2">
            {t("sbRule")}
            <Tooltip text={t("sbRuleTip")} />
          </label>
          <div className={`${segBox} grid grid-cols-3`} role="group" aria-label={t("sbRule")}>
            {SB_RULES.map((id) => (
              <button type="button" key={id} onClick={() => update({ sbRule: id })} aria-pressed={s.sbRule === id} className={segCell(s.sbRule === id)}>
                {t(RULE_OPTIONS[id].labelKey)}
              </button>
            ))}
          </div>
          {!search && (
            <p className="text-xs text-ink-3 leading-relaxed" data-testid="string-battle-rule-hint">
              {t(strings ? RULE_STRINGS_HINTS[s.sbRule] : RULE_OPTIONS[s.sbRule].hintKey) /* --- string-battle-alive --- */}
            </p>
          )}
        </div>
      </Searchable>
      )}
      <Searchable search={search} matches={matches} labelKey="sbStyle">
        <div className="space-y-2">
          <label className="flex items-center text-md text-ink-2">
            {t("sbStyle")}
            <Tooltip text={t("sbStyleTip")} />
          </label>
          <div className={`${segBox} grid grid-cols-3`} role="group" aria-label={t("sbStyle")} /* --- string-circle --- (three styles) */>
            {SB_STYLES.map((id) => (
              <button type="button" key={id} onClick={() => update({ sbStyle: id })} aria-pressed={s.sbStyle === id} className={segCell(s.sbStyle === id)}>
                {t(STYLE_OPTIONS[id].labelKey)}
              </button>
            ))}
          </div>
          {!search && <p className="text-xs text-ink-3 leading-relaxed">{t(STYLE_OPTIONS[s.sbStyle].hintKey)}</p>}
        </div>
      </Searchable>
      <Slider t={t} search={search} matches={matches} labelKey="sbBalls" tipKey="sbBallsTip" value={s.sbBalls} range={RANGES.sbBalls} onChange={(v) => update({ sbBalls: v })} display={String(s.sbBalls)} />
      {!search && !circle && (
        <p className="text-xs text-ink-3 leading-relaxed" data-testid="string-battle-palette">
          {rosterBalls > 0 ? t("sbRosterNote", { count: rosterBalls, balls: s.sbBalls }) : t("sbPaletteNote", { names: (sides ?? SB_PALETTE.map((p) => p.name)).slice(0, s.sbBalls).join(" · ") })}
        </p>
      )}
      {(!strings || all) && <Slider t={t} search={search} matches={matches} labelKey="sbLives" tipKey="sbLivesTip" value={s.sbLives} range={RANGES.sbLives} onChange={(v) => update({ sbLives: v })} display={String(s.sbLives)} /> /* --- string-battle-alive --- (the lives rule's) */}
      {(!circle || all) && <Slider t={t} search={search} matches={matches} labelKey="sbMaxStrings" tipKey="sbMaxStringsTip" value={s.sbMaxStrings} range={RANGES.sbMaxStrings} onChange={(v) => update({ sbMaxStrings: v })} display={String(s.sbMaxStrings)} />}
      <Slider t={t} search={search} matches={matches} labelKey="sbDuration" tipKey="sbDurationTip" value={s.sbDuration} range={RANGES.sbDuration} onChange={(v) => update({ sbDuration: v })} display={s.sbDuration === 0 ? t("sbDurationOff") : `${s.sbDuration}s`} />
      {/* --- steady-verdict --- (round two Z1c) the web and neon styles' steady verdict: the clip limit crowns the most live threads of
          the last seconds, not of one frame (lib/physics/modes/stringBattle.ts steadyThreadsPlay()). Shown with a Clip Limit under the
          strings rule only – the lives rule's lives and kills do not flicker –; the circle's own switch is StringCircleSection's,
          the one the settings search shows */}
      {!circle && !all && strings && s.sbDuration > 0 && <Toggle t={t} labelKey="scSteady" tipKey="sbSteadyTip" value={s.sbSteady} onChange={(v) => update({ sbSteady: v })} />}
      <Slider t={t} search={search} matches={matches} labelKey="sbFinaleSpeed" tipKey="sbFinaleSpeedTip" value={s.sbFinaleSpeed} range={RANGES.sbFinaleSpeed} onChange={(v) => update({ sbFinaleSpeed: v })} display={`${s.sbFinaleSpeed.toFixed(1)}×`} />
      {/* --- string-battle-alive --- the final duel's extras */}
      <Searchable search={search} matches={matches} labelKey="sbDuel">
        {/* --- slow-motion --- (review fix) the duel's cuts open no slow motion while the switch is off, but the hunt and the
            heartbeat stay: the toggle is live, so it is not shown as overridden (no dimming), only with a note under it */}
        <div className="space-y-1">
          <Toggle t={t} labelKey="sbDuel" tipKey="sbDuelTip" value={s.sbDuel} onChange={(v) => update({ sbDuel: v })} />
          {s.sbDuel && <SlowMotionOffNote settings={s} testId="sb-slow-motion-off" messageKey="duelOffNote" />}
        </div>
      </Searchable>
      {(s.sbStyle === "neon" || all) && (
        <Slider t={t} search={search} matches={matches} labelKey="sbWobble" tipKey="sbWobbleTip" value={s.sbWobble} range={RANGES.sbWobble} onChange={(v) => update({ sbWobble: v })} display={s.sbWobble === 0 ? t("sbWobbleOff") : `${Math.round(100 * s.sbWobble)}%`} />
      )}
      {(!circle || all) && (
        <Searchable search={search} matches={matches} labelKey="sbBadge">
          <Toggle t={t} labelKey="sbBadge" tipKey="sbBadgeTip" value={s.sbBadge} onChange={(v) => update({ sbBadge: v })} />
        </Searchable>
      )}
      {(s.sbStyle === "web" || all) && (
        <Searchable search={search} matches={matches} labelKey="sbHud">
          <Toggle t={t} labelKey="sbHud" tipKey="sbHudTip" value={s.sbHud} onChange={(v) => update({ sbHud: v })} />
        </Searchable>
      )}
      {(circle || all) && <StringCircleSection t={t} search={search} matches={matches} settings={s} update={update} /> /* --- string-circle --- */}
    </div>
  );
}
