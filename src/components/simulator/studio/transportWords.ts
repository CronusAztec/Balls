import { useLayoutEffect, type RefObject } from "react";

/*
 * --- transport-words --- (Round two, C9) The studio's transport bar keeps to one line and says as much as fits on it. Four of
 * its buttons carry a word beside their icon that can go: Fast export, Copy share link, Find and Restart (while a run plays).
 * Each gets its word, in that order, when the bar still sits on one line with it; a word that does not fit is read to a
 * screen reader only (the button's name and its title stay). Container widths could not do it: the words are up to twice as
 * long in Polish and Spanish ("Kopiuj link do udostępnienia"), so the bar measures itself: when its words change (a run
 * starts or ends, a recording, a search, another language) and when its width does.
 * --- transport-words --- (C-g3 review) The words must not change when a run starts or ends: they moved Find, Record Video,
 * Fast export and Copy share link 87-221 px sideways at every Start and finish. So before and after a run the bar holds the
 * room a run's controls take (Pause, Restart without its word and the 1x-8x speeds) unseen, marked data-run-room, under
 * Start or Restart Simulation: the bar has the same room in every state, and the same words fit. Restart's word comes last,
 * as it shows only while a run plays. Where even that room does not fit on the line with the rest (a phone, whose bar wraps
 * while a run plays), the fitter lets it go (data-room-off), as the page did before.
 * A word is a <span data-word="fast | share | find | restart" className="data-[word-off]:sr-only">; the fitter only sets and
 * removes data-word-off and data-room-off, attributes React never writes, so a render keeps what the fitter decided until the
 * fitter runs.
 * --- plate-redesign --- From 1024 px the bar is one line that never wraps, and a running fast export's readout is wider than
 * the button it replaces: the bar ran on under the settings panel, Cancel and Copy share link with it. There the readout is
 * its icon, the percentage and Cancel first (`data-export-detail`: its track, then its frame count, come back where they fit),
 * the room held for a run's controls goes, and Record Video falls to its icon if the line is still too long. Where that is not
 * enough (1024 px, a tablet held sideways) the speeds of the run on the stage go too, as they do below 1024 px: it waits meanwhile.
 */

/** The bar's words, best first: the first to show and the last to go (Restart's, a run's own, last of all). */
export const TRANSPORT_WORDS = ["fast", "share", "find", "restart"] as const;
export type TransportWord = (typeof TRANSPORT_WORDS)[number];

/** The attribute that turns a word off (the span's `data-[word-off]:sr-only` class reads it). */
export const WORD_OFF = "data-word-off";

/** --- transport-words --- (C-g3 review) The unseen room of a run's controls before and after a run, and the attribute that lets it go. */
export const RUN_ROOM = "data-run-room";
export const ROOM_OFF = "data-room-off";

/** A button (or anything inside one) marked `data-word-steady` changes no word's room: its new words are never longer (Link copied). */
export const WORD_STEADY = "data-word-steady";

/** --- plate-redesign --- The parts of a running export's readout that show only where the one-line bar has room for them. */
export const EXPORT_DETAIL = "data-export-detail";
/** From this width the bar is one line that does not wrap (globals.css). */
const ONE_LINE_BAR = "(min-width: 1024px)";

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
 * The room of a run's controls (data-run-room, before and after a run) stays when the bar holds it on one line with every
 * word off, so the words are those a playing run gets; otherwise it goes (data-room-off). Returns the words shown.
 * --- plate-redesign --- `oneLine`: the bar that never wraps (from 1024 px), where a running export's readout is fitted too.
 */
export function fitTransportWords(bar: WordBar, oneLine = false): TransportWord[] {
  const labels = Array.from(bar.querySelectorAll("[data-word]")).sort((a, b) => rank(a) - rank(b));
  for (const label of labels) label.setAttribute(WORD_OFF, "");
  const room = bar.querySelector(`[${RUN_ROOM}]`) as WordLabel | null;
  if (room) {
    room.removeAttribute(ROOM_OFF);
    if (!fits(bar)) room.setAttribute(ROOM_OFF, "");
  }
  // --- plate-redesign --- (what the one-line bar takes away while an export runs is back in every other state)
  const exporting = !!bar.querySelector('[data-fast-export="running"]');
  const record = bar.querySelector('[data-word-wide="record"]') as WordLabel | null;
  const details = exporting ? Array.from(bar.querySelectorAll(`[${EXPORT_DETAIL}]`)) : [];
  const speeds = bar.querySelector(".stage-speeds") as WordLabel | null;
  record?.removeAttribute(WORD_OFF);
  speeds?.removeAttribute(ROOM_OFF);
  for (const detail of details) detail.removeAttribute(WORD_OFF);
  if (exporting && oneLine) {
    room?.setAttribute(ROOM_OFF, "");
    for (const detail of details) detail.setAttribute(WORD_OFF, "");
    if (!fits(bar)) record?.setAttribute(WORD_OFF, "");
    if (!fits(bar)) speeds?.setAttribute(ROOM_OFF, "");
    // (the track, the last in the page, before the wider frame count)
    for (const detail of details.reverse()) {
      detail.removeAttribute(WORD_OFF);
      if (!fits(bar)) detail.setAttribute(WORD_OFF, "");
    }
  } else if (exporting) return [];
  if (!fits(bar)) return [];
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
      if (!gone) fitTransportWords(bar, window.matchMedia(ONE_LINE_BAR).matches);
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
