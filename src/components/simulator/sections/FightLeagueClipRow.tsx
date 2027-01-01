"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import MakeClipButton from "../studio/MakeClipButton";
import { Searchable, type Matcher, type Translate } from "../ControlPrimitives";
import { buttonClass } from "@/components/ui/Button";
import { scrollBehavior } from "@/lib/reducedMotion";
import type { SimulatorSettings } from "@/lib/settings";
import { flClipPlanAttr } from "@/lib/physics/modes/fightLeagueClip";
import { flClipBridge } from "../fightLeague/makeClip";
import { fightLengthKey } from "../fightLeague/useFightLength";
import { flDeal } from "./fightLeaguePanel";

/*
 * --- fight-panel --- The Fight League block's two presses, side by side: "Surprise me" deals fighters for the format on the
 * page, and "Make me a clip", the block's one solid button, finds a good run of the fight as it stands and sets the clip to the
 * whole of it (the page takes both back once it plays another run). It asks the page through `flClipBridge` (fightLeague/makeClip.ts), changes no other setting and writes no title or
 * caption. The line that answers a press lay under the panel's foot on a laptop: it is brought into view, while the two buttons are
 * still on the screen. Its state is on the row for the smoke suite (data-fl-clip-state, data-fl-clip-plan, data-fl-clip-sec).
 */

/** Search keys of the row (FIGHT_LEAGUE_KEYS adds them). */
export const FIGHT_LEAGUE_CLIP_KEYS = ["flSurprise", "flMakeClip"];

interface Props {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
  /** The page records, plays a batch or a race, or the fight's length is being changed: no clip can be made now. */
  off: boolean;
}

export default function FightLeagueClipRow({ t, search, matches, settings: s, update, off }: Props) {
  const status = useSyncExternalStore(flClipBridge.subscribe, flClipBridge.getStatus, flClipBridge.getServerStatus);
  const busy = status.state === "measuring" || status.state === "searching";
  const made = status.clip !== null;
  // nothing found: said of the fight that was searched, until the page holds another one
  const missed = status.state === "missed" && status.key === fightLengthKey(s);
  const line = missed ? t("flClipMissed") : status.clip && !busy ? t("flClipFound", { sec: status.clip.recordingSec }) : "";
  const row = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false); // (a clip made as the page opens, `?make=1`, moves nothing)
  useEffect(() => {
    if (!pressed.current || busy) return;
    pressed.current = false;
    const buttons = row.current?.getBoundingClientRect();
    if (!line || !row.current || !buttons) return;
    const seen = document.elementFromPoint(buttons.left + buttons.width / 2, buttons.top + buttons.height / 2);
    if (row.current.contains(seen)) answer.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
  }, [busy, line]);
  const make = () => {
    pressed.current = true;
    flClipBridge.request({ bucket: "own", story: "any" });
  };
  return (
    <div className="space-y-2" data-testid="fl-clip-block" data-fl-clip-state={status.state} data-fl-clip-plan={status.plan ? flClipPlanAttr(status.plan) : ""} data-fl-clip-ko={status.koFraction !== null ? status.koFraction.toFixed(3) : ""} data-fl-clip-sec={status.recordingSec ?? ""}>
      <div ref={row} className="flex flex-wrap gap-2">
        <Searchable search={search} matches={matches} labelKey="flSurprise">
          <button type="button" onClick={() => update(flDeal(s, Math.random))} disabled={busy} title={t("flSurpriseTip")} className={buttonClass({ className: "flex-auto" })} data-testid="fl-surprise">
            {t("flSurprise")}
          </button>
        </Searchable>
        <Searchable search={search} matches={matches} labelKey="flMakeClip">
          <MakeClipButton make={{ onMake: make, busy, made, disabled: off, kind: "start", asIs: false, daily: false }} title={t("flMakeClipTip")} className="flex-auto" testId="fl-make-clip" />
        </Searchable>
      </div>
      <p ref={answer} className="text-xs leading-snug text-ink-3 empty:hidden" data-testid="fl-clip-status" aria-live="polite">
        {line}
      </p>
    </div>
  );
}
