import { opensHere, type ArrivalClick } from "./playOnArrival";

/*
 * --- link-pending --- (round four S1.3) A tapped link answers at once. A card of the wall, a picture of the hero, a header
 * link or a Try it leads to a page whose code and data still have to arrive (0.8-4.1 s on a slow phone, measured), and until
 * then the tapped card looked exactly as before. The link's own click marks it, there and then: `data-pending` and
 * `aria-busy="true"` on the link. The browser paints the mark in the next frame, even while the page is busy with the
 * navigation: globals.css draws a bar along the link's foot at once and dims the link (and the card that holds it) from
 * 100 ms on, so a quick page does not blink. A static state, nothing moves (D10).
 * Only a click that loads another page here is marked: a plain click (opensHere: the main button, no key that asks for a new
 * tab or window, not taken by something else) on a link without a target or a download, to an address other than the one
 * shown (not this page, not a hash on it) and not the header's link to the page itself (aria-current="page"). Each of those
 * stays on this page, and a mark there would stay for good (measured: Gallery on the gallery). The page that arrives takes
 * the marked link away with the page it leaves; Back before it arrives (popstate) and a page the browser keeps and shows again
 * (pageshow) take the marks away.
 * The site's pages import this module: it imports nothing but lib/playOnArrival.ts (no engine, no settings).
 */

/** The parts of a link the mark reads and writes: an <a> element (the tests hand a stand-in). */
export interface PendingLink {
  readonly href: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** A click on a link: what opensHere reads, and the link whose handler it is (React's MouseEvent of an <a>). */
export interface PendingClick extends ArrivalClick {
  currentTarget: PendingLink | null;
}

/** The address shown (window.location). */
export interface PendingHere {
  href: string;
  origin: string;
  pathname: string;
  search: string;
}

/** Where the marks hear the steps that take them away (window). */
export interface PendingEvents {
  addEventListener(type: "pageshow" | "popstate", listener: () => void): void;
}

/** The attribute that marks a link on its way (globals.css dims it). */
export const PENDING_ATTRIBUTE = "data-pending";

const marked = new Set<PendingLink>();
const heard = new WeakSet<PendingEvents>();

/** A path without its closing slash (the export's addresses end in one, a link's may not). */
const pathOf = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/** True when a click on `link` loads another page here: not a new tab or a download, not this page, not a hash on it. */
export function leadsAway(link: PendingLink, here: PendingHere): boolean {
  const target = link.getAttribute("target");
  if ((target && target !== "_self") || link.hasAttribute("download") || link.getAttribute("aria-current") === "page") return false;
  let to: URL;
  try {
    to = new URL(link.href, here.href);
  } catch {
    return false;
  }
  return to.origin !== here.origin || pathOf(to.pathname) !== pathOf(here.pathname) || to.search !== here.search;
}

/** Takes every mark away (the page is shown again, or the visitor went Back before the next page arrived). */
export function clearPending(): void {
  for (const link of marked) {
    link.removeAttribute(PENDING_ATTRIBUTE);
    link.removeAttribute("aria-busy");
  }
  marked.clear();
}

/**
 * A link's click (its onClick, or onClickCapture beside a click handler of its own): marks the link when the click loads
 * another page here. True when it marked.
 */
export function pendingClick(
  e: PendingClick,
  here: PendingHere | null = typeof window === "undefined" ? null : window.location,
  events: PendingEvents | null = typeof window === "undefined" ? null : window,
): boolean {
  const link = e.currentTarget;
  if (!link || !here || !opensHere(e) || !leadsAway(link, here)) return false;
  link.setAttribute(PENDING_ATTRIBUTE, "");
  link.setAttribute("aria-busy", "true");
  marked.add(link);
  if (events && !heard.has(events)) {
    heard.add(events);
    events.addEventListener("pageshow", clearPending);
    events.addEventListener("popstate", clearPending);
  }
  return true;
}
