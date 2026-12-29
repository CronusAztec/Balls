/*
 * --- plate-redesign --- (AX1-4, AX1-12) A row of tabs or chips that scrolls sideways on a phone shows the one the visitor
 * reaches: the browser leaves an item that is half past the edge where it is, under the row's fade, so its name and its focus ring
 * could not be read. The row alone scrolls, never the page. Used by the gallery's tabs and chips (GalleryShelfMemory.tsx), the
 * landing page's row of families (ShelfLink.tsx) and the modes wall's chips (ModesOverview.tsx).
 */

/** The start of a row: its own padding and the focus ring (px). */
const START_ROOM = 16;
/** The end of a row: its fade, 3rem (px). */
const END_ROOM = 48;

/**
 * How far a row scrolls (px, negative: back) so that an item lies between its start and its fade; 0 for an item that does
 * already. An item wider than that room is shown from its start.
 */
export function rowShift(item: { left: number; right: number }, row: { left: number; right: number }): number {
  const start = item.left - row.left - START_ROOM;
  const end = item.right - row.right + END_ROOM;
  if (start < 0) return start;
  return end > 0 ? Math.min(end, start) : 0;
}

/** Brings an item of a scrolling row into view in that row, at once. An item that is not drawn moves nothing. */
export function showInRow(item: Element, row: Element): void {
  const box = item.getBoundingClientRect();
  if (box.width > 0) row.scrollLeft += rowShift(box, row.getBoundingClientRect());
}

/**
 * The same for the item the keyboard has just reached (an onFocus handler). A press of the mouse focuses too, and a row that moved
 * between the press and the release would lose the click, so only a focus the browser draws a ring for counts.
 */
export function showFocusInRow(e: { target: Element }, row: Element | null): void {
  if (row && e.target.matches(":focus-visible")) showInRow(e.target, row);
}
