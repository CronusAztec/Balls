"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";
import WatermarkBadge from "@/components/billing/WatermarkBadge";
import { IconBolt, IconCheck, IconChevronRight, IconLink, IconShuffle, IconVideo } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { useMediaQuery } from "@/components/ui/useMediaQuery"; // --- run-end-dock ---
import { modeNeighbours } from "@/lib/siteDesign";
import { StageModeContext, stepToMode } from "./StageStrip"; // --- run-end-next ---
import { formatRunSeconds } from "@/lib/daily"; // --- daily-panel ---
import { copyDailyLink } from "../DailyChallengeUi";
import type { DailyResult } from "../useDailyChallenge";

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
 * --- run-end-dock --- (round four S2.1) On a phone or a portrait tablet (the sheet's layout: the query of Controls.tsx and
 * globals.css) the run's end is a dock, one row fixed right above the tab rail, and the page never moves: the card under the
 * bar scrolled a 360 × 740 phone's page 60 px, its stage frame flush with the header, and still ended under the rail with
 * Next mode hidden, and with the sheet open it lay wholly behind the panel. The dock holds the verdict (its words show
 * whole where the buttons leave room, else only its tick), Export (a short word, its whole name kept for a screen reader,
 * and only the icon on a phone under 344 px), Copy link to this run as an icon that turns into a tick for 2 s, New run as
 * an icon (a pinned run) and Next mode as a chevron with the mode's name, cut short as the row needs. It hides while the
 * sheet is open (the run-status region still says the line, and closing the sheet shows the dock). Its styles are in
 * globals.css. Beside the stage (a laptop, a phone held sideways at 768 px and up) the card stays under the bar, and the
 * page moves only as far as keeps the stage frame whole under the sticky header: at 844 × 390 the card used to scroll the
 * canvas's top to -131.
 * --- whole-run-export --- (round four S2.3) Export this run renders the whole run, however long (the page asks the fast export
 * for its length), and is off while an export runs, with aria-busy, as a second press did nothing.
 * --- run-end-dock --- (S2 review) A phone held sideways (under 500 px tall) keeps the card under the bar: there the stage
 * frame alone fills the room between the header and the rail and the sticky bar lies over its foot, so the dock covered the
 * whole bar (Restart Simulation, Record Video, Fast export) and the canvas's end banner, and only a 211 px scroll freed
 * them. The card's end scroll (at most the room above the stage frame) leaves the banner and the bar in view, the card a
 * swipe away. In the dock the verdict's tick and words are one piece, shown whole or not at all (a lone tick was left on a
 * 390 px phone), and New run is a shuffle, not Restart Simulation's arrow (another run, not this one again).
 * --- daily-panel --- (1.21.1) A finished daily challenge's panel stands under the bar, which on most phones (390 × 664) is behind
 * the dock: nothing on the screen said the challenge was done. Its dock says so in the verdict's place, with the run's length,
 * and its link button copies the challenge's link; Export and Next mode keep only their icons there under 30rem of row.
 */
export default function RunEndCard({
  seconds,
  pinned,
  exportDisabled,
  onExport,
  onCopyLink,
  onNewRun,
  daily = null,
}: {
  /** The run's length (s). */
  seconds: number;
  /** The run's seed is pinned: Restart plays it again, New run plays another. */
  pinned: boolean;
  /** Export this run is off; "busy": off while an export runs (--- whole-run-export --- the button says it is busy). */
  exportDisabled: boolean | "busy";
  onExport: () => void;
  onCopyLink: () => void;
  onNewRun: () => void;
  /** --- daily-panel --- The daily challenge this run finished (null: none). */
  daily?: DailyResult | null;
}) {
  const t = useTranslations("Simulator");
  // --- run-end-next ---
  const studio = useTranslations("SiteRedesign.studio");
  const modes = useTranslations("Modes");
  const mode = useContext(StageModeContext);
  const next = mode ? (modeNeighbours(mode)?.next ?? null) : null;
  const nextLabel = next ? studio("nextMode", { name: modes(`${next}.name`) }) : "";
  const fast = useTranslations("FastExport"); // --- run-end-dock --- (a namespace only the studio page carries: no page's HTML grows)
  // --- run-end-dock --- (round four S2.1) the dock, not a card: one row by the bar
  // --- plate-redesign --- at every width below 1024 px (the sheet layout and the sideways one, globals.css): the row over the
  // bar's second row on the first, a column of icons beside the bar's on the second. Never a card over or under the picture
  // (the card below is what stands only where the browser answers neither width query)
  const narrow = useMediaQuery("(max-width: 1023.98px)");
  const dock = narrow;
  // --- plate-redesign --- beside the bar's column of icons (the sideways layout, globals.css) the dock's export, the whole run, is a
  // film and not a second bolt: the bolt there is the bar's Fast export, the clip's length
  const sideways = useMediaQuery("(min-width: 768px) and (max-width: 1023.98px) and (orientation: landscape), (max-width: 1023.98px) and (orientation: landscape) and (max-height: 500px)");
  // --- plate-redesign --- from 1024 px the run's end is a block of the notes column beside the stage: the verdict as the
  // state line, Export this run as the one solid button, and the other ways on as text links under it
  const notes = useMediaQuery("(min-width: 1024px)");
  const [copied, setCopied] = useState(false);
  // --- run-end-focus --- (round five sweep) Export this run is off while its export runs, so a press from the keyboard left
  // the focus on the page: it goes on to the export's Cancel in the transport bar, as the bar's own Fast export does, and
  // from there back to the bar's Fast export once the clip is out (FastExportSection.tsx, fast-export-focus). A press whose
  // button did not hold the focus, or an export that does not start (Record Video instead), changes nothing.
  const exportRun = (e: { currentTarget: HTMLElement }) => {
    const button = e.currentTarget; // (read now: an event's currentTarget is gone once its handler returns)
    const held = document.activeElement === button;
    onExport();
    if (!held) return;
    // (the export may first set its run up again: its Cancel is looked for over 4 s, then given up)
    const until = performance.now() + 4000;
    const pass = () => {
      const cancel = document.querySelector<HTMLButtonElement>('.studio-transport [data-fast-export="running"] button');
      if (cancel) {
        if (!document.activeElement || document.activeElement === document.body || document.activeElement === button) cancel.focus({ preventScroll: true });
        return;
      }
      if (performance.now() < until) window.setTimeout(pass, 50);
    };
    window.setTimeout(pass, 0);
  };
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // --- run-end-next --- (S2 review) Beside the stage nothing covers the card: a card wholly on the screen leaves the page
  // where it is, and one the fold cuts moves up only as far as the fold. (With Next mode the card is taller, and a scroll
  // that kept 64 px clear of a phone's rail took a finished run's strip under the sticky header on a laptop: 43 px at
  // 1280 × 720 in Polish, 63 px at 1366 × 657.)
  // --- run-end-dock --- (round four S2.1) ...and never further than keeps the stage frame whole under the sticky header, so
  // the canvas and its end banner stay in view (a phone held sideways at 844 × 390 scrolled 207-251 px, the canvas's top to
  // -131). The dock is fixed above the rail and moves nothing.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || dock) return;
    const over = el.getBoundingClientRect().bottom - window.innerHeight;
    if (over <= 0) return;
    const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const frame = document.querySelector(".stage-frame")?.getBoundingClientRect().top;
    const room = frame === undefined ? over : Math.max(0, frame - (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0));
    window.scrollBy({ top: Math.min(over, room), behavior });
  }, [dock]);
  const dailyWords = useTranslations("Daily"); // --- daily-panel ---
  const copy = () => {
    if (daily) return void copyDailyLink(daily.challenge).then(() => setCopied(true), () => {});
    onCopyLink();
    setCopied(true);
  };
  // (--- run-end-dock --- S2 review: the tick and the words in one piece, which the dock shows whole or not at all)
  const verdict = (className: string) => (
    <p className={className}>
      <span className="inline-flex items-center gap-2">
        <IconCheck size={16} className="shrink-0 text-ok" />
        <span className="num">{t("runOver", { seconds: seconds.toFixed(1) })}</span>
      </span>
    </p>
  );
  // --- plate-redesign --- (from 1024 px: a block of the notes column, RunEndNotes below)
  if (notes) return <RunEndNotes seconds={seconds} exportRun={exportRun} exportDisabled={exportDisabled} onCopyLink={onCopyLink} pinned={pinned} onNewRun={onNewRun} next={next && mode ? () => stepToMode(next, mode) : null} nextLabel={nextLabel} />;
  if (!dock)
    return (
      <div ref={ref} className="flex scroll-mb-[calc(var(--studio-rail-h,0px)+12px)] flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-surface-1 px-3 py-2.5 sm:px-4" data-testid="run-end">
        {verdict("flex min-w-0 items-center gap-2 text-sm font-medium text-ink")}
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto">
          <Button variant="primary" size="sm" onClick={exportRun} disabled={!!exportDisabled} aria-busy={exportDisabled === "busy" || undefined} icon={<IconBolt size={16} />}>
            {t("exportThisRun")}
            <WatermarkBadge compact tone="inherit" /* --- free-watermark --- (the clip carries the watermark on Free; the filled button's own ink) */ />
          </Button>
          <Button variant="secondary" size="sm" onClick={onCopyLink} icon={<IconLink size={16} />}>
            {t("copyRunLink")}
          </Button>
          {pinned && (
            <Button variant="ghost" size="sm" onClick={onNewRun} title={t("newRunTip")} icon={<IconShuffle size={16} /> /* --- run-end-dock --- (S2 review) another run: not Restart's arrow */}>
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
  const copyName = daily ? dailyWords("copyResult") : t("copyRunLink"); // --- daily-panel ---
  // --- run-end-dock --- (round four S2.1) the sheet's layout: one row fixed above the tab rail (globals.css), the page unmoved
  return (
    <div className="run-dock" data-testid="run-end" data-daily={daily ? "" : undefined}>
      {daily && (
        <p className="run-dock-daily" data-testid="run-dock-daily">
          {dailyWords("resultTitle", { number: daily.challenge.number })} · <span className="num whitespace-nowrap">{dailyWords("resultTime", { seconds: formatRunSeconds(daily.ms) })}</span>
        </p>
      )}
      {!daily && <>{verdict("run-dock-verdict")}</>}
      <Button variant="primary" size="sm" onClick={exportRun} disabled={!!exportDisabled} aria-busy={exportDisabled === "busy" || undefined} title={t("exportThisRun")} icon={sideways ? <IconVideo size={16} /> : <IconBolt size={16} />} className="shrink-0" data-dock-export="">
        <span className="sr-only">{t("exportThisRun")}</span>
        <span aria-hidden="true" data-dock-word="">
          {fast("runEndExport")}
        </span>
        <WatermarkBadge compact quiet /* --- free-watermark --- (its words stay in the button's name) --- plate-redesign --- (no tag drawn: the bar's foot line says it in words) */ />
      </Button>
      <Button variant="secondary" size="sm" onClick={copy} aria-label={copyName} title={copyName} icon={copied ? <IconCheck size={16} className="text-ok" /> : <IconLink size={16} />} className="min-w-8 shrink-0 [@media(pointer:coarse)]:min-w-11" data-dock-link="" />
      {pinned && <Button variant="ghost" size="sm" onClick={onNewRun} aria-label={t("newRun")} title={t("newRunTip")} icon={<IconShuffle size={16} />} className={cx("min-w-8 shrink-0 [@media(pointer:coarse)]:min-w-11", daily && "@max-[20rem]:hidden")} />}
      {next && mode && (
        <Button variant="ghost" size="sm" onClick={() => stepToMode(next, mode)} aria-label={nextLabel} title={nextLabel} icon={<IconChevronRight size={16} className="shrink-0" />} className="run-dock-next" data-testid="run-end-next">
          <span className="min-w-0 truncate">{modes(`${next}.name`)}</span>
        </Button>
      )}
    </div>
  );
}

// --- plate-redesign --- The finished run in the notes column beside the frame (from 1024 px): the state line, the solid
// Export this run (the one solid button in view then) and the other three as text links. The same handlers as the card's.
function RunEndNotes({ seconds, exportRun, exportDisabled, onCopyLink, pinned, onNewRun, next, nextLabel }: { seconds: number; exportRun: (e: { currentTarget: HTMLElement }) => void; exportDisabled: boolean | "busy"; onCopyLink: () => void; pinned: boolean; onNewRun: () => void; next: (() => void) | null; nextLabel: string }) {
  const t = useTranslations("Simulator");
  const link = "text-link cursor-pointer text-left text-sm";
  return (
    <div className="run-end-notes" data-testid="run-end">
      <p className="stage-state">
        <span className="num">{t("runOver", { seconds: seconds.toFixed(1) })}</span>
      </p>
      <Button variant="primary" size="md" block onClick={exportRun} disabled={!!exportDisabled} aria-busy={exportDisabled === "busy" || undefined} icon={<IconBolt size={16} />}>
        {t("exportThisRun")}
        <WatermarkBadge compact quiet /* --- free-watermark --- (the clip carries the watermark on Free: in the button's name, the foot line says it in words) */ />
      </Button>
      <div className="run-end-links">
        <button type="button" onClick={onCopyLink} className={link}>
          {t("copyRunLink")}
        </button>
        {pinned && (
          <button type="button" onClick={onNewRun} title={t("newRunTip")} className={link}>
            {t("newRun")}
          </button>
        )}
        {next && (
          <button type="button" onClick={next} title={nextLabel} className={link} data-testid="run-end-next">
            {nextLabel}
          </button>
        )}
      </div>
    </div>
  );
}
