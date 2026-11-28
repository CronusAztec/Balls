import { useLayoutEffect, type RefObject } from "react";

/*
 * --- transport-words --- (Round two, C9) The studio's transport bar keeps to one line and says as much as fits on it. Four of
 * its buttons carry a word beside their icon that can go: Fast export, Copy share link, Restart (while a run plays) and Find.
 * Each gets its word, in that order, when the bar still sits on one line with it; a word that does not fit is read to a
 * screen reader only (the button's name and its title stay). Container widths could not do it: the words are up to twice as
 * long in Polish and Spanish ("Kopiuj link do udostępnienia"), and a run adds the 1x-8x speeds, so the bar measures itself:
 * when its words change (a run starts or ends, a recording, a search, another language) and when its width does.
 * A word is a <span data-word="fast | share | restart | find" className="data-[word-off]:sr-only">; the fitter only sets and
 * removes data-word-off, an attribute React never writes, so a render keeps what the fitter decided until the fitter runs.
 */

/** The bar's words, best first: the first to show and the last to go. */
export const TRANSPORT_WORDS = ["fast", "share", "restart", "find"] as const;
export type TransportWord = (typeof TRANSPORT_WORDS)[number];

/** The attribute that turns a word off (the span's `data-[word-off]:sr-only` class reads it). */
export const WORD_OFF = "data-word-off";

/** A button (or anything inside one) marked `data-word-steady` changes no word's room: its new words are never longer (Link copied!). */
export const WORD_STEADY = "data-word-steady";

interface Box {
  top: number;
  bottom: number;
}

/**
 * Whether a wrapping flex row holds its items on one line: nothing spills past its end, and every item that takes room
 * overlaps every other one vertically (an item that wrapped sits wholly below the first line).
 */
export function onOneLine(items: readonly Box[], scrollWidth: number, clientWidth: number): boolean {
  if (scrollWidth > clientWidth + 1) return false;
  const boxes = items.filter((b) => b.bottom - b.top > 0);
  if (boxes.length < 2) return true;
  return Math.max(...boxes.map((b) => b.top)) < Math.min(...boxes.map((b) => b.bottom));
}

/** The parts of the DOM the fitter reads and writes (an HTMLElement; tests hand it a model). */
export interface WordBar {
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly children: ArrayLike<{ getBoundingClientRect(): Box }>;
  querySelector(selector: string): unknown;
  querySelectorAll(selector: string): ArrayLike<WordLabel>;
}
export interface WordLabel {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

const rank = (label: WordLabel) => {
  const at = TRANSPORT_WORDS.indexOf(label.getAttribute("data-word") as TransportWord);
  return at < 0 ? TRANSPORT_WORDS.length : at;
};
const fits = (bar: WordBar) => onOneLine(Array.from(bar.children, (c) => c.getBoundingClientRect()), bar.scrollWidth, bar.clientWidth);

/**
 * Gives the bar's words, best first, each one that still leaves the bar on one line (a longer one that does not fit lets a
 * later, shorter one try). None while a fast export's progress takes the room, and none where even the icons wrap (a phone).
 * Returns the words shown.
 */
export function fitTransportWords(bar: WordBar): TransportWord[] {
  const labels = Array.from(bar.querySelectorAll("[data-word]")).sort((a, b) => rank(a) - rank(b));
  for (const label of labels) label.setAttribute(WORD_OFF, "");
  if (bar.querySelector('[data-fast-export="running"]') || !fits(bar)) return [];
  const shown: TransportWord[] = [];
  for (const label of labels) {
    label.removeAttribute(WORD_OFF);
    if (fits(bar)) shown.push(label.getAttribute("data-word") as TransportWord);
    else label.setAttribute(WORD_OFF, "");
  }
  return shown;
}

/** Whether a change inside the bar can change a word's room (one inside a `data-word-steady` button cannot). */
function moves(record: MutationRecord): boolean {
  const node = record.target instanceof Element ? record.target : record.target.parentElement;
  return !node?.closest(`[${WORD_STEADY}]`);
}

/**
 * Keeps the transport bar's words fitted: once it mounts, after every change of its contents (in the same task, before the
 * browser paints), and on the next frame after the bar changes size for any other reason (a new width, the site's font
 * arriving late) or once the fonts are in. Not inside the ResizeObserver's callback: a size changed there is a ResizeObserver
 * loop. The fit gives the same words for the same bar, so the size change of its own fit ends there.
 */
export function useTransportWords(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar || typeof MutationObserver === "undefined" || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    let gone = false;
    const fit = () => {
      if (!gone) fitTransportWords(bar);
    };
    const fitSoon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    // (the fitter's own attribute is not watched: only what React renders into the bar)
    const changes = new MutationObserver((records) => {
      if (records.some(moves)) fit();
    });
    changes.observe(bar, { subtree: true, childList: true, characterData: true, attributeFilter: ["class"] });
    const sizes = new ResizeObserver(fitSoon);
    sizes.observe(bar);
    void document.fonts?.ready.then(fitSoon);
    return () => {
      gone = true;
      changes.disconnect();
      sizes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}
