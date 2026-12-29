"use client";

import type { MouseEvent, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { showFocusInRow } from "@/lib/rowIntoView"; // --- plate-redesign ---
import { SHOW_SHELF_EVENT, type ShelfId } from "@/lib/siteDesign";

/*
 * --- hero-shelves --- (Round two, C10) A link to one shelf of the modes wall (/?family=battle#modes), for the shelf row under
 * the landing page's hero (Hero.tsx HeroShelves). Its href works without a script and in a new tab: the landing page opens
 * on the wall with that shelf. A plain click on the landing page itself does what the footer's shelf links do (the wall shows
 * the shelf in place through SHOW_SHELF_EVENT and goes to its own top, so the page is not loaded a second time), with one
 * step more: the shelf's address becomes a new history entry, so Back returns to the hero, as it does after the hero's
 * "See the modes". Back from a card's studio shows the shelf again, as the wall keeps it in the address. A click that opens
 * the link elsewhere (a new tab, a window) is the browser's, and one the wall does not answer follows the link.
 * (C-g2 review) The wall writes that entry when it answers ({ shelf, push: true }, ModesOverview's show), before it scrolls:
 * a link written here first would leave a second entry under the page the link then loads, whenever no wall answers (a tap
 * before the wall's script runs, or this link on a page without the wall).
 * --- plate-redesign --- (AX1-12) The keyboard brings a chip that is past the row's edge into view in its row.
 */
export default function ShelfLink({ shelf, className, children }: { shelf: ShelfId; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!window.dispatchEvent(new CustomEvent(SHOW_SHELF_EVENT, { detail: { shelf, push: true }, cancelable: true }))) e.preventDefault();
  };
  return (
    <Link href={`/?family=${shelf}#modes`} className={className} onClick={onClick} onFocus={(e) => showFocusInRow(e, e.currentTarget.closest("ul"))} data-hero-shelf={shelf}>
      {children}
    </Link>
  );
}
