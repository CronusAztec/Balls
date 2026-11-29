/*
 * --- play-on-arrival --- (round two C2, J-1) A click on one of the site's own ways into the studio plays the run it opens
 * at once, as a pick in the studio's own mode picker does: a mode card of the wall, a picture of the hero, a look of the
 * landing page's row, a mode page's Open in the studio, the gallery's Try it and the hero's Open the studio. The visitor
 * chose that run already; the ready screen asked a second time.
 * The click leaves a one-shot word here, in this module's memory while the page lives, never in the address or the
 * browser's storage: a shared link, an address typed or pasted, a link from another site, a new tab and a reload start
 * with nothing here, and their run waits for Start as before (a link names a run, it never starts one by itself).
 * The word names the address it was left for and lasts a short while: the studio takes it once, when its engine is ready,
 * and only for its own address (Simulator.tsx), so a click that never arrived (a navigation Back cancelled) leaves nothing
 * for a later visit.
 */

/** How long a click's word waits for its studio (the studio's script may still be loading on a slow phone). */
export const ARRIVAL_MS = 30_000;
/**
 * How long the studio waits for the browser to let the sound start before it plays the run without it. A browser that keeps
 * the sound off without a press of its own (the click was on the page before) plays the run silent, and its sound comes in
 * with the first tap or key.
 */
export const ARRIVAL_SOUND_WAIT_MS = 400;

let left: { query: string; at: number } | null = null;

/**
 * The query of a studio link (a link relative to the locale, `/simulator?mode=race&seed=3`, or a full path), written the way
 * the studio's own address reads it (URLSearchParams), so both spellings of a value compare equal; null for a link that
 * does not lead to the studio.
 */
export function studioLinkQuery(href: string): string | null {
  const [path, query = ""] = href.split("#")[0].split("?");
  if (!/(^|\/)simulator\/?$/.test(path)) return null;
  return new URLSearchParams(query).toString();
}

/** The parts of a click that say whether its link opens here: the main button, no key that asks for a new tab or window. */
export interface ArrivalClick {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

/** True for a click whose link opens in this page (a new tab or window, or a click something else took, has no studio here). */
export function opensHere(click: ArrivalClick): boolean {
  return click.button === 0 && !click.ctrlKey && !click.metaKey && !click.shiftKey && !click.altKey && !click.defaultPrevented;
}

/** A click on a studio link `href` (a link's own onClick): leaves the word for the studio it opens, when it opens here. */
export function playOnArrivalClick(click: ArrivalClick, href: string, at = Date.now()): void {
  if (!opensHere(click)) return;
  const query = studioLinkQuery(href);
  if (query !== null) left = { query, at };
}

/**
 * The studio's question, once its engine is ready: did a click on this site open it at `query` (its address's query) a
 * moment ago? The word is used up by the question, whatever the answer.
 */
export function takePlayOnArrival(query: string, at = Date.now()): boolean {
  const word = left;
  left = null;
  return !!word && word.query === new URLSearchParams(query).toString() && at - word.at >= 0 && at - word.at < ARRIVAL_MS;
}

/** Forgets the word (the tests start from a page no click opened). */
export function resetPlayOnArrival(): void {
  left = null;
}

const HUSH = () => undefined;
const held = new WeakMap<object, object>();

/**
 * The studio's sound while a run that started on arrival waits for its first tap: `voice` (the page's tone generator) with
 * every play call dropped and every other call kept. The page's frame loop goes on handing it the run's sounds, so what a
 * sound also does on the canvas (a face's wide eyes on a break) happens as with the sound on; a suspended audio context
 * would keep each of them instead and play them all at once at the first tap. One stand-in per voice.
 */
export function heldVoice<T extends object>(voice: T): T {
  const known = held.get(voice) as T | undefined;
  if (known) return known;
  const stand = new Proxy(voice, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      return typeof key === "string" && /^play[A-Z]/.test(key) ? HUSH : (value as (...args: unknown[]) => unknown).bind(target);
    },
  });
  held.set(voice, stand);
  return stand;
}
