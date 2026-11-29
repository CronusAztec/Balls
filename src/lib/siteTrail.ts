/*
 * --- site-nav --- Which page of the site the visitor was on before this one, while the pages change without a reload (the
 * header of every page reports its path here). The studio's back arrow reads it: when the visitor came from a page of this
 * site, going back in the browser's history returns them there, to the card or the place they left (--- back-arrow ---,
 * round two C1: a mode page, the gallery or Pricing as well as the landing page); a link could only lead to the wall's top.
 * Kept in memory alone: a reload, a new tab or a link from elsewhere starts with no page before, and the arrow is a link.
 * --- back-arrow --- So does a page the browser stepped back or forward to (its Back and Forward buttons, or the arrow's
 * own step back): the entry behind it is not known here, it may even be another site's, so the arrow is a link there too.
 * A language switch also passes through here: it shows the same page again under a new history state, so it hands the
 * old state over, and the modes wall finds its search there and knows the visitor did not just arrive. It also forgets the
 * page before: the history entry behind the switched page is in the old language, so a step back would change the
 * language back, and the arrow is a link to the wall in the new one.
 */

let before: string | null = null;
let now: string | null = null;
let handed: { path: string; state: unknown; at: number } | null = null;
/** --- back-arrow --- The address (the location's path) the page shown now was reported at. */
let nowAt: string | null = null;
/** --- back-arrow --- The address the browser last stepped to through its history, until a page at another address reports. */
let stepped: string | null = null;
/** --- back-arrow --- The popstate listener is on (once per document, for good: see hearHistorySteps). */
let hearing = false;
/** How long a handed-over state waits for its page (a switch that never arrived must not mark a later visit). */
const HAND_OVER_MS = 10_000;

/**
 * The header's report: the page shown now (its path without the language, "/" for the landing page), and the address it is
 * shown at (the location's path: --- back-arrow --- a page at the address the browser stepped to has no known page before).
 */
export function visitPage(path: string, address?: string): void {
  if (path === now) return;
  before = now;
  now = path;
  nowAt = address ?? null;
  // (a step to another address than this page's is an old one: this page came by a link)
  if (stepped !== nowAt) stepped = null;
}

/**
 * --- back-arrow --- (round two C1) The browser stepped through its history (Back, Forward, or the arrow's own step back) to
 * `address`, the location's path. It may be heard before the page there reports or after it (React renders a popstate's
 * page at once, inside the router's own listener), so either order counts. A step that stays on its page (the wall's
 * shelves) leaves the next page, reported at another address, to have come by a link as usual.
 */
export function steppedTo(address: string): void {
  stepped = address;
}

/**
 * --- back-arrow --- Hears the browser's steps through its history in `win`: one popstate listener per document, never
 * removed. It cannot live and die with a page's header: the router renders the stepped-to page inside its own popstate
 * listener, so the old header's listener is gone before its turn, and a new one added then is not called for that event.
 */
export function hearHistorySteps(win: Pick<Window, "addEventListener" | "location">): void {
  if (hearing) return;
  hearing = true;
  win.addEventListener("popstate", () => steppedTo(win.location.pathname), { capture: true });
}

/** The page shown before this one, or null when this is the first page of the visit or one the browser stepped to. */
export function pageBefore(): string | null {
  return stepped !== null && stepped === nowAt ? null : before;
}

/** A language switch forgets the page before this one (the page itself stays the one shown). */
export function forgetBefore(): void {
  before = null;
}

/** A language switch hands this page's history state on to the same page in the new language. */
export function handOverState(path: string, state: unknown, at = Date.now()): void {
  handed = { path, state, at };
}

/** The state handed over to the page at `path` a moment ago, once: null for another page, a second ask or a late one. */
export function takeHandedState(path: string, at = Date.now()): unknown {
  const held = handed;
  handed = null;
  return held && held.path === path && at - held.at >= 0 && at - held.at < HAND_OVER_MS ? held.state : null;
}

/** Forgets the trail (the tests start from a first page). */
export function resetTrail(): void {
  before = null;
  now = null;
  handed = null;
  nowAt = null;
  stepped = null;
}
