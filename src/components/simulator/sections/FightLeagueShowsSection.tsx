"use client";

import { useState } from "react";
import Tooltip from "../Tooltip";
import { Searchable, Slider, Toggle, segBox, segCell, type Matcher, type Translate } from "../ControlPrimitives";
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { flFinaleSecOf, flPanelValue, flShowKind, flWinHoldSecOf } from "@/lib/physics/modes/fightLeague";
import { isHouseLook } from "@/lib/clipLook"; // --- fight-panel ---
import { FL_SEEDINGS, flBestOfGames, flClockText, flShowClipEstimateSec, sanitizeFlEntrants, type FlSeeding } from "@/lib/physics/modes/fightLeagueShow";

/*
 * --- fl-overhaul --- (Stage 5) The Fight League block's shows (rendered inside FightLeagueSection; the gallery is in
 * ./FightLeagueMatchups.tsx):
 *
 *  - the show settings by format: Best of (a series on 1v1 / 2v2 / 3v3, a bracket's final), a bracket's entrants, size and
 *    seeding, a boss rush's challengers, waves, the boss's HP and its heal, the interlude's card, and the clip's expected
 *    length (no fast-forward: a presentation rate is out of scope);
 *  - the VS card's win chance (simulated) switch.
 *
 * Every value lives in SimulatorSettings (URL keys flBo, flE, flBr, flSd, flBw, flBoss, flBh, flCard, flOd); the numbers are
 * uncapped number fields with comfort ranges (`FIGHT_LEAGUE_RANGES`), committed through `flPanelValue()` (a series' length
 * rounds up to an odd one, counts to whole numbers).
 */

/** Search keys of the shows' controls (FIGHT_LEAGUE_KEYS adds them). */
export const FIGHT_LEAGUE_SHOW_KEYS = ["flShows", "flBestOf", "flEntrants", "flBracketSize", "flSeeding", "flBossWaves", "flBossHp", "flBossHeal", "flCardSec", "flOdds", "flBoutCap" /* --- unlimited-sizes --- */];

const SEEDING_LABELS: Record<FlSeeding, string> = { rating: "flSeedingRating", random: "flSeedingRandom", listed: "flSeedingListed" };

export interface FightLeagueShowsProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
  /** The run's measured length (s; null: not measured). */
  lengthSec: number | null;
}

/** The show settings of the match type (a series, a bracket, a boss rush), the clip's expected length and the win chance switch. */
export default function FightLeagueShowsSection({ t, search, matches, settings: s, update, lengthSec }: FightLeagueShowsProps) {
  const kind = flShowKind({ match: s.flMatch, bestOf: s.flBestOf });
  const seriesOn = s.flMatch === "1v1" || s.flMatch === "2v2" || s.flMatch === "3v3" || s.flMatch === "bracket";
  const pool = s.flMatch === "bracket" || s.flMatch === "boss";
  // the entrant list is typed freely and committed (sanitised: the known ids and tokens) on blur or Enter
  const [entrants, setEntrants] = useState(s.flEntrants);
  const [seen, setSeen] = useState(s.flEntrants);
  if (seen !== s.flEntrants) {
    // (a link, a preset or another arena changed the list: the field follows – state adjusted while rendering)
    setSeen(s.flEntrants);
    setEntrants(s.flEntrants);
  }
  const commitEntrants = () => {
    const clean = sanitizeFlEntrants(entrants);
    setEntrants(clean);
    if (clean !== s.flEntrants) update({ flEntrants: clean });
  };
  const num = (field: "flBestOf" | "flBracketSize" | "flBossWaves" | "flBossHp" | "flBossHeal" | "flCardSec" | "flBoutCap" /* --- unlimited-sizes --- */) => (v: number) => update({ [field]: flPanelValue(field, v) } as Partial<SimulatorSettings>);
  // --- fight-panel --- the measured length (the panel's Fight length row) with the finale and the hold; the estimate until it is there
  const estimate = kind === "single" ? 0 : lengthSec !== null ? lengthSec + flFinaleSecOf(s) + flWinHoldSecOf(s) : flShowClipEstimateSec({ kind, bestOf: s.flBestOf, bracketSize: s.flBracketSize, bossWaves: s.flBossWaves, cardSec: s.flCardSec, hp: s.flHp, rules: s.flRules /* --- heavy-rules --- */ });
  return (
    <div className="space-y-3" data-testid="fl-shows" data-fl-show-kind={kind}>
      <Searchable search={search} matches={matches} labelKey="flShows">
        <p className="pt-1 text-sm font-medium text-ink-3">
          {t("flShows")}
          <Tooltip text={t("flShowsTip")} />
        </p>
      </Searchable>
      {seriesOn && <Slider t={t} search={search} matches={matches} labelKey="flBestOf" tipKey="flBestOfTip" value={s.flBestOf} range={RANGES.flBestOf} onChange={num("flBestOf")} display={flBestOfGames(s.flBestOf) > 1 ? t("flBestOfN", { n: flBestOfGames(s.flBestOf) }) : t("flBestOfOne")} />}
      {pool && (
        <Searchable search={search} matches={matches} labelKey="flEntrants">
          <div className="space-y-1.5">
            <label className="flex items-center text-md text-ink-2" htmlFor="fl-entrants">
              {t("flEntrants")}
              <Tooltip text={t("flEntrantsTip")} />
            </label>
            <input
              id="fl-entrants"
              type="text"
              value={entrants}
              placeholder={s.flMatch === "boss" ? "random:marvel" : "random:marvel, division:dc"}
              onChange={(e) => setEntrants(e.target.value)}
              onBlur={commitEntrants}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEntrants();
              }}
              className="w-full rounded border border-line-strong bg-transparent px-2.5 py-1.5 text-sm text-ink hover:border-ink focus:border-ink"
              data-testid="fl-entrants"
              spellCheck={false}
            />
          </div>
        </Searchable>
      )}
      {s.flMatch === "bracket" && (
        <>
          <Slider t={t} search={search} matches={matches} labelKey="flBracketSize" tipKey="flBracketSizeTip" value={s.flBracketSize} range={RANGES.flBracketSize} onChange={num("flBracketSize")} display={String(s.flBracketSize)} />
          <Searchable search={search} matches={matches} labelKey="flSeeding">
            <div className="space-y-2">
              <label className="flex items-center text-md text-ink-2">
                {t("flSeeding")}
                <Tooltip text={t("flSeedingTip")} />
              </label>
              <div className={`${segBox} grid grid-cols-3`} role="group" aria-label={t("flSeeding")}>
                {FL_SEEDINGS.map((sd) => (
                  <button type="button" key={sd} onClick={() => update({ flSeeding: sd })} aria-pressed={s.flSeeding === sd} className={segCell(s.flSeeding === sd)} data-testid={`fl-seeding-${sd}`}>
                    {t(SEEDING_LABELS[sd])}
                  </button>
                ))}
              </div>
            </div>
          </Searchable>
        </>
      )}
      {s.flMatch === "boss" && (
        <>
          <Slider t={t} search={search} matches={matches} labelKey="flBossWaves" tipKey="flBossWavesTip" value={s.flBossWaves} range={RANGES.flBossWaves} onChange={num("flBossWaves")} display={String(s.flBossWaves)} />
          <Slider t={t} search={search} matches={matches} labelKey="flBossHp" tipKey="flBossHpTip" value={s.flBossHp} range={RANGES.flBossHp} onChange={num("flBossHp")} display={`×${s.flBossHp}`} />
          <Slider t={t} search={search} matches={matches} labelKey="flBossHeal" tipKey="flBossHealTip" value={s.flBossHeal} range={RANGES.flBossHeal} onChange={num("flBossHeal")} display={`${Math.round(100 * s.flBossHeal)}%`} />
        </>
      )}
      {kind !== "single" && s.flRules !== "heavy" /* --- heavy-rules --- (no card between two matches) */ && <Slider t={t} search={search} matches={matches} labelKey="flCardSec" tipKey="flCardSecTip" value={s.flCardSec} range={RANGES.flCardSec} onChange={num("flCardSec")} display={`${s.flCardSec}s`} />}
      {/* --- unlimited-sizes --- a bracket's and a boss rush's bout cap (45 s by default, the old FL_BOUT_CAP_SEC; 0 lifts it) */}
      {(kind === "bracket" || kind === "boss") && <Slider t={t} search={search} matches={matches} labelKey="flBoutCap" tipKey="flBoutCapTip" value={s.flBoutCap} range={RANGES.flBoutCap} onChange={num("flBoutCap")} display={s.flBoutCap > 0 ? `${s.flBoutCap}s` : t("flTimeCapOff")} />}
      {kind !== "single" && (
        <p className="text-xs text-ink-3" data-testid="fl-clip-estimate" data-sec={Math.round(estimate)}>
          {t("flClipLength", { time: flClockText(estimate) })}
        </p>
      )}
      {!isHouseLook(s) /* --- fight-panel --- (the house look draws no win chances) */ && (
        <Searchable search={search} matches={matches} labelKey="flOdds">
          <Toggle t={t} labelKey="flOdds" tipKey="flOddsTip" value={s.flOdds} onChange={(v) => update({ flOdds: v })} caseStyle="title" />
        </Searchable>
      )}
    </div>
  );
}
