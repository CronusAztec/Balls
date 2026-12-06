"use client";

import { useContext, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";
import WatermarkBadge from "@/components/billing/WatermarkBadge";
import { IconBolt, IconCheck, IconChevronRight, IconLink, IconRestart } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { modeNeighbours } from "@/lib/siteDesign";
import { StageModeContext, stepToMode } from "./StageStrip"; // --- run-end-next ---

/*
 * --- run-end --- What to do next once a run is over, under the stage's transport bar: in the page, never on the canvas, so
 * it is never recorded and nothing covers or dims the canvas's own end banner. The run's length, Export this run (the fast
 * export builds this very run again from its start), Copy link to this run (the link carries the run's seed) and, while the
 * run is pinned (a found, shared or planned run), New run, which lets the pin go and plays another. Restart Simulation stays
 * in the transport bar, where Start and Pause were.
 * --- run-end-next --- (round three S2.1) The card leads on: Next mode: <name> is the step the strip's right arrow takes
 * (stepToMode), one press from a finished run to the next mode of the wall, playing. The card reads the mode from the
 * panel's StageModeContext, as the strip does, so the page hands it nothing new; a mode the wall does not show has no such
 * button. The longest label is wider than a 320 px phone's card (Polish: 314 px against 296), so the button never asks for
 * more than the card's width and its words end in an ellipsis (its title and its name for a screen reader stay whole). On
 * a phone (a stage under 26rem) its words may take two lines, as the strip's mode name does, and beside New run (a pinned
 * run) it goes on that button's row with what room the row has left, from 9rem up, so the card never grows a fourth row of
 * buttons: on a 360 px phone the longest label shows whole there, on a 320 px one "Next mode:" and the start of the name.
 * Without New run it keeps a row of its own unless it fits whole beside Copy link, and with more room it is a button like
 * the others, on one line.
 * --- run-status --- (round three S2.1) The run's length is no live region of its own any more: it mounted with its words,
 * and a screen reader hears a region only when it was on the page before them. The page's run-status region says the line.
 */
export default function RunEndCard({
  seconds,
  pinned,
  exportDisabled,
  onExport,
  onCopyLink,
  onNewRun,
}: {
  /** The run's length (s). */
  seconds: number;
  /** The run's seed is pinned: Restart plays it again, New run plays another. */
  pinned: boolean;
  exportDisabled: boolean;
  onExport: () => void;
  onCopyLink: () => void;
  onNewRun: () => void;
}) {
  const t = useTranslations("Simulator");
  // --- run-end-next ---
  const studio = useTranslations("SiteRedesign.studio");
  const modes = useTranslations("Modes");
  const mode = useContext(StageModeContext);
  const next = mode ? (modeNeighbours(mode)?.next ?? null) : null;
  const nextLabel = next ? studio("nextMode", { name: modes(`${next}.name`) }) : "";
  // (on a phone the card may come up under the fold or the tab bar: the page scrolls just enough to show it, once)
  // --- run-end-next --- (S2 review) Only the sheet's tab rail (a phone or a portrait tablet: the query of Controls.tsx and
  // globals.css) covers the page's foot, so only there does the card keep 64 px clear of it (its scroll-mb: the rail and
  // 12 px). Beside the stage nothing covers it: a card wholly on the screen leaves the page where it is, and one the fold
  // cuts moves up only as far as the fold. (With Next mode the card is taller, and the 64 px scrolled a finished run's
  // strip under the sticky header on a laptop: 43 px at 1280 × 720 in Polish, 63 px at 1366 × 657.)
  // --- run-end-next --- (round three, fix) In the sheet the page moves at most as far as keeps the stage frame whole under
  // the sticky header: the canvas and its end banner stay in view. Next mode made the card 50 px taller, and the card's
  // scroll-mb took a 360 × 740 phone's stage 54 px under the header in Polish (114 px of scroll, the frame's top at 2). On
  // a phone that short or shorter the card's last row then stays under the tab rail, one swipe away (42 px of the card at
  // 360 × 740, which scrolls 60 px); from 390 × 844 up the card ends above the rail and the page does not move.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sheet = !!window.matchMedia?.("(max-width: 767.98px), (max-width: 899.98px) and (orientation: portrait)").matches;
    const over = el.getBoundingClientRect().bottom - (window.innerHeight - (sheet ? 64 : 0));
    if (over <= 0) return;
    const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (sheet) {
      const frame = document.querySelector(".stage-frame")?.getBoundingClientRect().top;
      const room = frame === undefined ? over : Math.max(0, frame - (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0));
      window.scrollBy({ top: Math.min(over, room), behavior });
    } else window.scrollBy({ top: over, behavior });
  }, []);
  return (
    <div ref={ref} className="flex scroll-mb-[calc(var(--studio-rail-h,0px)+12px)] flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-surface-1 px-3 py-2.5 sm:px-4" data-testid="run-end">
      <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
        <IconCheck size={16} className="shrink-0 text-ok" />
        <span className="num">{t("runOver", { seconds: seconds.toFixed(1) })}</span>
      </p>
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto">
        <Button variant="primary" size="sm" onClick={onExport} disabled={exportDisabled} icon={<IconBolt size={16} />}>
          {t("exportThisRun")}
          <WatermarkBadge compact tone="inherit" /* --- free-watermark --- (the clip carries the watermark on Free; the filled button's own ink) */ />
        </Button>
        <Button variant="secondary" size="sm" onClick={onCopyLink} icon={<IconLink size={16} />}>
          {t("copyRunLink")}
        </Button>
        {pinned && (
          <Button variant="ghost" size="sm" onClick={onNewRun} title={t("newRunTip")} icon={<IconRestart size={16} />}>
            {t("newRun")}
          </Button>
        )}
        {/* --- run-end-next --- the next mode of the wall, playing: the strip's right arrow as a button with its words */}
        {next && mode && (
          <Button variant="ghost" size="sm" onClick={() => stepToMode(next, mode)} title={nextLabel} icon={<IconChevronRight size={16} className="shrink-0" />} className={cx("max-w-full min-w-0", pinned && "@max-[26rem]:max-w-max @max-[26rem]:flex-[1_1_9rem]")} data-testid="run-end-next">
            <span className="truncate @max-[26rem]:line-clamp-2 @max-[26rem]:text-left @max-[26rem]:leading-tight @max-[26rem]:whitespace-normal">{nextLabel}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
