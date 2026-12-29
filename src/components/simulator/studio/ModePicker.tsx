"use client";

import { useMemo, useRef } from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import Dialog from "@/components/ui/Dialog";
import ModesOverview from "@/components/site/ModesOverview";
import type { ModeId } from "@/lib/physics/types";
import { labGameNames, labGamesOf } from "@/lib/modeSearch"; // --- mode-search --- (round three S2.3) the games' names, from the messages; --- lab-game-search ---

/*
 * --- site-redesign --- The studio's mode picker: the modes wall (its rows, its family chips) in a dialog, opened from the
 * Mode group and the stage strip. A card switches the mode in place (the select-mode event the simulator listens to) and
 * closes the dialog; the section inside keeps id="modes".
 * --- plate-redesign --- Ruled rows and the plate of the row in focus, no picture cards. The dialog keeps its height while a
 * search shortens the list, so nothing jumps under the pointer.
 * --- mode-shelves --- The wall brings its search, sort, Recent row and arrow keys (ModesOverview.tsx, variant "picker"). It
 * says what the dialog focuses on open (the search field, or the current card on a touch screen), and the random pick
 * takes its name from the studio's own "Surprise me".
 * --- mode-search --- (round three S2.3) Its search finds Mode Lab by the names of the catalog's games in the page's language,
 * as the landing page's wall does: a new game of the catalog is found with no edit here. (Round three, fix) On a Polish or
 * Spanish page their English names answer too, as on the wall.
 * --- lab-game-search --- (round four S3.1) And a game's own name opens that game: its card comes first and switches to Mode
 * Lab on the game (Mode Lab's card look with its blp; the studio reads no gallery look). The names are the page's language's
 * alone: the studio's messages hold no other language's.
 */
export default function ModePicker({ current, onClose }: { current: ModeId; onClose: () => void }) {
  const t = useTranslations("SiteRedesign");
  const controls = useTranslations("Controls");
  const focusRef = useRef<HTMLElement | null>(null);
  const blueprints = (useMessages() as Record<string, unknown>).Blueprints;
  const labWords = labGameNames(blueprints, useLocale()); // --- mode-search --- (round three, fix: and the English names off en)
  const labGames = useMemo(() => labGamesOf(blueprints), [blueprints]); // --- lab-game-search ---
  return (
    <Dialog title={t("studio.modePicker")} closeLabel={t("dialog.close")} onClose={onClose} placement="center" aboveKeyboard initialFocus={focusRef} className="h-[min(760px,calc(100dvh-32px))]">
      <ModesOverview interactive variant="picker" current={current} onPicked={onClose} focusRef={focusRef} surpriseLabel={controls("flSurprise")} searchWords={{ blueprint: labWords }} labGames={labGames} />
    </Dialog>
  );
}
