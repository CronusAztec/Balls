"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Tooltip from "../Tooltip";
import { Searchable, selectClass, type Matcher, type Translate } from "../ControlPrimitives";
import { FL_TIER_SIZES, flTierFileName, flTierGroupKey, flTierGroups, parseFlTierGroup, type FlTierGroup, type FlTierSize } from "@/lib/physics/modes/fightLeagueTier";
import { tierCard } from "../fightLeague/cards";
import { flFontsReady } from "../fightLeague/text";
import { downloadExport } from "@/lib/recording/fastRender";

/*
 * --- fl-overhaul --- (Stage 6) The Fight League block's tier list, the last row of More fight settings (rendered inside
 * FightLeagueSection; its clip is ./FightLeagueClipRow.tsx's):
 *
 *  - Tier list (fl-tier-list, fl-tier-story): a division's or a conference's card (`tierCard()` in fightLeague/cards.ts on an
 *    offscreen canvas) downloaded as a 1080 × 1350 or 1080 × 1920 PNG (canvas.toBlob, the export's download path); data-fl-tier
 *    names the last card's group, data-fl-tier-size its size.
 */

/** Search keys of the tier list (FIGHT_LEAGUE_KEYS adds them). */
export const FIGHT_LEAGUE_CREATOR_KEYS = ["flTierList"];

export interface FightLeagueCreatorProps {
  t: Translate;
  search: string;
  matches: Matcher;
}

export default function FightLeagueCreatorSection({ t, search, matches }: FightLeagueCreatorProps) {
  const fl = useTranslations("FightLeague");
  const [tierKey, setTierKey] = useState("division:marvel");
  const [tierBusy, setTierBusy] = useState(false);
  const [lastTier, setLastTier] = useState<{ group: string; size: string } | null>(null);
  const groupLabel = (g: FlTierGroup) => (g.kind === "division" ? fl(`division_${g.id}`) : fl(`conference_${g.id}`));
  const groups = flTierGroups();

  const makeTier = async (size: FlTierSize) => {
    const group = parseFlTierGroup(tierKey);
    if (!group || tierBusy) return;
    setTierBusy(true);
    try {
      await flFontsReady();
      const { width, height } = FL_TIER_SIZES[size];
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      tierCard(ctx, group, { width, height }, { title: t("flTierTitle", { group: groupLabel(group) }), subtitle: t("flTierSubtitle"), disclaimer: t("flTierDisclaimer") });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) return;
      downloadExport(blob, "png", flTierFileName(group, width, height).replace(/\.png$/, ""));
      setLastTier({ group: group.id, size: `${width}x${height}` });
    } finally {
      setTierBusy(false);
    }
  };

  return (
    <div className="space-y-3" data-testid="fl-creator">
      <Searchable search={search} matches={matches} labelKey="flTierList">
        <div className="space-y-2" data-testid="fl-tier-block" data-fl-tier={lastTier?.group ?? ""} data-fl-tier-size={lastTier?.size ?? ""}>
          <label className="flex items-center text-md text-ink-2" htmlFor="fl-tier-group">
            {t("flTierList")}
            <Tooltip text={t("flTierListTip")} />
          </label>
          <select id="fl-tier-group" value={tierKey} onChange={(e) => setTierKey(e.target.value)} className={`${selectClass} text-sm`} data-testid="fl-tier-group">
            <optgroup label={t("flTierDivisions")}>
              {groups
                .filter((g) => g.kind === "division")
                .map((g) => (
                  <option key={flTierGroupKey(g)} value={flTierGroupKey(g)}>
                    {groupLabel(g)}
                  </option>
                ))}
            </optgroup>
            <optgroup label={t("flTierConferences")}>
              {groups
                .filter((g) => g.kind === "conference")
                .map((g) => (
                  <option key={flTierGroupKey(g)} value={flTierGroupKey(g)}>
                    {groupLabel(g)}
                  </option>
                ))}
            </optgroup>
          </select>
          <div className="grid grid-cols-2 gap-1">
            <button type="button" onClick={() => void makeTier("post")} disabled={tierBusy} className="px-2 py-1.5 rounded text-xs font-medium border border-line-strong text-ink-2 hover:border-ink hover:text-ink cursor-pointer disabled:opacity-60" data-testid="fl-tier-list">
              {t("flTierPost")}
            </button>
            <button type="button" onClick={() => void makeTier("story")} disabled={tierBusy} className="px-2 py-1.5 rounded text-xs font-medium border border-line-strong text-ink-2 hover:border-ink hover:text-ink cursor-pointer disabled:opacity-60" data-testid="fl-tier-story">
              {t("flTierStory")}
            </button>
          </div>
        </div>
      </Searchable>
    </div>
  );
}
