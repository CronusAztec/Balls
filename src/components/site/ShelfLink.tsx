"use client";

import type { MouseEvent, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { SHOW_SHELF_EVENT, wallStateFromSearch, wallStateToSearch, type ShelfId } from "@/lib/siteDesign";

/*
 * --- hero-shelves --- (Round two, C10) A link to one shelf of the modes wall (/?family=battle#modes), for the shelf row under
 * the landing page's hero (Hero.tsx HeroShelves). Its href works without a script and in a new tab: the landing page opens
 * on the wall with that shelf. A plain click on the landing page itself does what the footer's shelf links do (the wall shows
 * the shelf in place through SHOW_SHELF_EVENT and goes to its own top, so the page is not loaded a second time), with one
 * step more: first the shelf's address becomes a new history entry, so Back returns to the hero, as it does after the hero's
 * "See the modes". Back from a card's studio shows the shelf again, as the wall keeps it in the address. A click that opens
 * the link elsewhere (a new tab, a window) is the browser's, and one the wall does not answer follows the link.
 */
export default function ShelfLink({ shelf, className, children }: { shelf: ShelfId; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    try {
      // (the wall's address for this shelf: its sort kept, the search left out, as the wall writes it; the entry is pushed
      // before the wall scrolls, so the browser keeps the hero's scroll position for Back)
      const search = wallStateToSearch({ ...wallStateFromSearch(window.location.search), shelf, query: "" }, window.location.search);
      if (search !== window.location.search || window.location.hash) window.history.pushState(null, "", `${window.location.pathname}${search}`);
    } catch {
      /* an address that cannot be written: the wall still shows the shelf, and Back leaves the page as before */
    }
    if (!window.dispatchEvent(new CustomEvent(SHOW_SHELF_EVENT, { detail: shelf, cancelable: true }))) e.preventDefault();
  };
  return (
    <Link href={`/?family=${shelf}#modes`} className={className} onClick={onClick} data-hero-shelf={shelf}>
      {children}
    </Link>
  );
}
