"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom"; // --- hero-shelves --- (C-g2 review) the shelf is drawn before focus moves to its chip
import { useLocale, useTranslations } from "next-intl";
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import { Link } from "@/i18n/navigation";
import type { ModeId } from "@/lib/physics/types";
import { MODE_SHELF_IDS, MODE_SORT_IDS, SHOW_SHELF_EVENT, WALL_QUERY_MAX, isNewMode, modeShelves, shelfOf, sortModes, wallStateFromSearch, wallStateToSearch, type ModeSort, type ShelfId } from "@/lib/siteDesign";
import { closedLine, findLabGame, searchModes, type LabGame, type ModeSearchItem } from "@/lib/modeSearch"; // --- mode-search --- --- lab-game-search ---
import { readRecentModes, rememberRecentMode } from "@/lib/modeRecent"; // --- mode-shelves ---
import { takeHandedState } from "@/lib/siteTrail"; // --- site-nav --- a language switch hands the wall's history state over
import { showFocusInRow } from "@/lib/rowIntoView"; // --- plate-redesign ---
import { cardHref, cardQuery } from "@/lib/thumbnails/heroMoments"; // --- card-looks ---
import type { SelectModeLook } from "@/lib/studioLooks"; // --- card-looks --- (a type only: the studio's half reads the settings)
import { BUILD_VERSION } from "@/lib/buildInfo";
import { assetPath } from "@/lib/site";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Kbd from "@/components/ui/Kbd";
import { inputClass } from "@/components/ui/Field";
import { IconArrowRight, IconClose, IconGrid, IconSearch, IconShuffle } from "@/components/ui/icons";
import { MaskIcon, MaskIconStyle } from "./MaskIcon"; // --- icon-mask ---
import { modePagePath } from "@/lib/modePagePath"; // --- mode-pages ---
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival ---
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---
import { cx } from "@/components/ui/cx";

/** Heading key (Headings namespace) of each mode family; a family without one falls back to its chip label. */
const CATEGORY_HEADINGS = { escape: "modesEscape", rhythm: "modesRhythm", battle: "modesBattle" /* --- odd-string-battle --- */, journey: "modesJourney" /* --- gerald-journey --- */, lab: "modesLab" /* --- blueprint --- */ } as const;
// --- mode-shelves --- the wall's headings are its shelves' (lib/siteDesign.ts): a shelf named like a family of the registry
// keeps that family's heading, the three shelves a visitor's words added have their own
const HEADING_KEYS: Readonly<Record<string, string>> = { ...CATEGORY_HEADINGS, music: "modesMusic", loops: "modesLoops", smash: "modesSmash" };

/**
 * --- mode-shelves --- What the studio's mode picker remembers while the page lives: the shelf, the sort and how far its
 * list was scrolled. The dialog is rendered only while it is open, so its own state is gone at every close.
 */
const pickerMemory: { shelf: ShelfId | "all"; sort: ModeSort; scrollTop: number | null } = { shelf: "all", sort: "featured", scrollTop: null };

/**
 * The sort's down arrow in the second ink, drawn as the select's background: the paper's on the landing page, the plate's in the
 * studio's picker (a picture in a data address cannot read a colour of the page).
 */
const sortArrow = (ink: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='${ink}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='m5.5 8 4.5 4.5L14.5 8'/></svg>`)}")`;
const SORT_ARROW_PAPER = sortArrow("#45454b");
const SORT_ARROW_PLATE = sortArrow("#a8a8b0");

/** The nearest ancestor that scrolls its content (the dialog's body, for the picker). */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowY;
    if (overflow === "auto" || overflow === "scroll") return at;
  }
  return null;
}

/**
 * --- mode-shelves --- What the landing page's wall keeps in its history entry: the search a visitor typed. An entry that
 * holds it has shown the wall before (Back, Forward, a reload), so the wall leaves the scroll position alone there.
 */
const WALL_HISTORY_KEY = "jblWall";
function wallHistoryOf(state: unknown): { q: string } | null {
  const kept: unknown = state && typeof state === "object" ? (state as Record<string, unknown>)[WALL_HISTORY_KEY] : null;
  const q = kept && typeof kept === "object" ? (kept as { q?: unknown }).q : null;
  return typeof q === "string" ? { q: q.slice(0, WALL_QUERY_MAX) } : null;
}
function wallHistory(): { q: string } | null {
  try {
    return wallHistoryOf(window.history.state);
  } catch {
    return null;
  }
}

/**
 * --- plate-redesign --- The landing page's index in `count` columns of whole families, in the wall's order: a column is a
 * run of families that follow each other, so the index reads down the columns in the order of the chips over it, and a
 * phone's one column and the two columns below 1024 px (the same list, flowing) keep that order too. Every way to cut the
 * list into `count` runs is tried and the one whose tallest column is shortest wins, then the one whose shortest column is
 * tallest. A family's height is its rows plus two for its heading and the gap over it.
 * (review fix) The columns were packed for height alone, which put Smash under Escape: the second chip, Battle, led to the
 * third group on a phone.
 * --- plate-redesign --- (decision 13) The wall's order is Escape, Smash, Battle, Music, Loops, Journey, Lab now
 * (lib/siteDesign.ts), so the runs are Escape and Smash, Battle and Music, then Loops, Journey and Lab: 18, 18 and 14 modes
 * under two, two and three headings, with the chips in the same order. Nothing here changed for it: the order did.
 */
function packColumns<T extends { modes: readonly unknown[] }>(families: readonly T[], count: number): T[][] {
  if (families.length <= count) return families.map((f) => [f]);
  // (the cuts: every rising list of the places where the columns after the first start)
  const cuts = (from: number, left: number): number[][] => (left === 0 ? [[]] : families.slice(from).flatMap((_, i) => cuts(from + i + 1, left - 1).map((rest) => [from + i, ...rest])));
  let best: { columns: T[][]; tallest: number; shortest: number } | null = null;
  for (const starts of cuts(1, count - 1)) {
    const bounds = [0, ...starts, families.length];
    const columns = bounds.slice(0, -1).map((start, i) => families.slice(start, bounds[i + 1]));
    const heights = columns.map((c) => c.reduce((sum, f) => sum + f.modes.length + 2, 0));
    const tallest = Math.max(...heights);
    const shortest = Math.min(...heights);
    if (!best || tallest < best.tallest || (tallest === best.tallest && shortest > best.shortest)) best = { columns, tallest, shortest };
  }
  return best ? best.columns : [families.slice()];
}

/*
 * The modes wall. --- site-redesign --- Every mode as a poster card under its heading, with filter chips. On the landing
 * page a card links to the studio with that mode; inside the studio's mode picker (`interactive`) a card dispatches the
 * DOM event the simulator listens to, so the mode switches in place, and `onPicked` closes the picker. The section keeps
 * id="modes" either way.
 * --- mode-shelves --- The headings and chips are the shelves of lib/siteDesign.ts (escape, smash, battle, music, loops,
 * journey and lab modes: what a visitor looks for, not the registry's families of lib/modes.ts). Above them, a bar that
 * stays under the header while the wall is in view: a search field (lib/modeSearch.ts: names, one-liners, shelves and
 * search words, in the page's language and in English), a sort (Featured, Newest, A to Z) and the chips, which scroll
 * sideways on a narrow screen. A search or a sort other than Featured shows one flat grid. A card of a mode that arrived in
 * the last two minor versions wears a "New" badge.
 * On the landing page the shelf and the sort live in the address (?family=battle&sort=az, written with replaceState and
 * read after mount, so the first render is the server's), and "/" focuses the search. What a visitor types into the search
 * stays out of the address: it is kept in this history entry's state, so Back and a reload bring it back (a link may still
 * carry ?q=merge, and the wall takes it over). The address never keeps "#modes" once the wall is shown: with it, Back from
 * the studio would land at the top of the wall and not at the card the visitor left from. In the picker the search takes
 * the focus on open (on a touch screen the current card does, so no keyboard covers the cards; a letter typed on a card or
 * a chip goes into the search all the same: --- picker-keys ---), a Recent row under the
 * chips holds the last picks, the shelf, the sort and the scroll position are remembered, the current card is scrolled
 * into view, the arrow keys move between the cards, and "Surprise me" picks a mode at random. On a touch screen the
 * keyboard's search key only closes the keyboard, and on a screen under 500 px high (a phone held sideways) the bar scrolls
 * away with the wall, so the cards keep the room.
 * --- card-looks --- A card opens the look its picture shows (lib/thumbnails/heroMoments.ts cardQuery: the picture's settings,
 * or its look on the page's start pace, and its seed where that run ends inside the clip): the landing page's card links there,
 * and the picker's card of another mode sends it with the mode. The current mode's card switches to it as before.
 * --- play-on-arrival --- (round two C2) The landing page's card plays its run as the studio opens (lib/playOnArrival.ts), as
 * the picker's card plays at once.
 * --- link-pending --- (round four S1.3) The landing page's card dims at the tap until the studio arrives (lib/linkPending.ts).
 * --- mode-search --- (round three S2.3) `searchWords` gives a mode more words its search finds it by: the landing page and the
 * picker hand Mode Lab the names of its catalog's games in the page's language (this wall reads no Blueprints message: the
 * landing page's client messages do not hold them).
 * --- lab-game-search --- (round four S3.1) `labGames`: Mode Lab's games, of which the one a search names (lib/modeSearch.ts
 * findLabGame: "last one", "cienki", "hielo fino") comes first, on a card of its own while Mode Lab is in the list. The landing
 * page's card links to the game's look (its gallery look, or Mode Lab's card look on that game) and plays it on arrival; the
 * picker's sends Mode Lab with that look, the current mode or not. Its picture is its gallery look's, or none (never Ring
 * Breaker's, the Mode Lab card's). It carries data-lab-game, not data-mode-card: it is no mode card, so the picker's arrow keys,
 * its tab stop, the found count and the card counts stay the modes'. Enter in the search opens it, and in the picker the down
 * arrow goes to it first.
 * --- plate-redesign --- On the landing page (variant "page") the wall is an index, not a grid of cards: beside the side head
 * (the title, the sentence, the way to the modes index with its pictures) every mode is a ruled row, its name and its
 * one-liner, under its family's heading on an ink rule. From 1024 px three columns hold whole families (packColumns: the
 * wall's order cut into three runs, so the index reads down the columns in the order of the chips, the columns as close to
 * level as that allows); from 640 px the list flows in two columns, on a phone in one, in that order too. A shelf, a search or a sort shows its rows in the same columns. The whole row
 * is the link to the studio (the name's ::after covers it), with the way to the mode's page at its end, and "New" is a word
 * beside the name. In the side column one square plate shows the picture of the row under the pointer or the focus (the
 * first row's until then); it stays in view while the index scrolls and is not drawn below 1024 px. The bar with the search,
 * the sort and the shelves stays, over the index. The studio's picker (variant "picker") is the same list in the dialog: one
 * column of ruled rows (a name, one sentence), the current mode's on surface-2, with the plate of the row in focus at the right
 * from 1024 px. The Recent row is names as text links, Surprise me an outlined button, and no row wears a badge: Current and
 * New are words at the row's end.
 */
export default function ModesOverview({
  interactive = false,
  current,
  onPicked,
  variant = "page",
  focusRef,
  surpriseLabel,
  searchWords,
  labGames,
}: {
  interactive?: boolean;
  current?: ModeId;
  onPicked?: () => void;
  variant?: "page" | "picker";
  /** The picker's dialog focuses this on open: the wall points it at its search field, or at the current card on a touch screen. */
  focusRef?: RefObject<HTMLElement | null>;
  /** The name of the picker's random pick (the studio's "Surprise me"); without it there is no such button. */
  surpriseLabel?: string;
  /** --- mode-search --- (round three S2.3) More search words per mode, in the page's language (Mode Lab: its games' names). */
  searchWords?: Partial<Record<ModeId, string>>;
  /** --- lab-game-search --- (round four S3.1) Mode Lab's games, in the page's language: the one a search names opens first. */
  labGames?: readonly LabGame[];
}) {
  const t = useTranslations("Modes");
  const headings = useTranslations("Headings");
  const s = useTranslations("SiteRedesign");
  const locale = useLocale();
  const picker = variant === "picker";
  const [shelf, setShelf] = useState<ShelfId | "all">(picker ? pickerMemory.shelf : "all");
  const [sort, setSort] = useState<ModeSort>(picker ? pickerMemory.sort : "featured");
  const [query, setQuery] = useState("");
  /** The landing page has read its address: only then may the wall write it. */
  const [addressRead, setAddressRead] = useState(false);
  // --- mode-shelves --- the picker's last picks, read for its first render: the picker exists only in the browser, after a
  // click, and a row that arrived after the list was scrolled would push the list down at every opening
  const [recent] = useState<ModeId[]>(() => (picker ? readRecentModes() : []));
  /** Counts the times the address gained "#modes" on this page (a link of the page itself): the wall drops it again. */
  const [hashSeen, setHashSeen] = useState(0);
  /** The card the arrow keys last stood on (the picker's one tab stop among the cards). */
  const [stoodOn, setStoodOn] = useState<ModeId | null>(null);
  const [chipsFade, setChipsFade] = useState(false);
  /** --- plate-redesign --- The row under the pointer or the focus: the side plate shows its picture (the landing page). */
  const [pointed, setPointed] = useState<ModeId | "lab" | null>(null); // ("lab": the row of the game a search names)
  // (when the page scrolls, the browser reports the row that slid under a resting mouse as entered, at the place the mouse already
  // was. After a wheel that is the row the pointer is on, and the plate follows it. While the keyboard's focus set the plate, only a
  // pointer that moved may take it: the focus scrolls the page itself)
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  const plateOfFocus = useRef(false);
  const pointAt = (id: ModeId | "lab") => {
    const onRow = (e: { clientX: number; clientY: number }) => {
      const at = pointerAt.current;
      pointerAt.current = { x: e.clientX, y: e.clientY };
      if (plateOfFocus.current && (!at || (at.x === e.clientX && at.y === e.clientY))) return;
      plateOfFocus.current = false;
      setPointed(id);
    };
    return { onPointerEnter: onRow, onPointerMove: onRow };
  };
  const focusAt = (id: ModeId | "lab") => {
    plateOfFocus.current = true;
    setPointed(id);
  };
  const sectionRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  /** Where the wall's content starts, right under the bar. */
  const startRef = useRef<HTMLDivElement>(null);
  /** --- plate-redesign --- The landing page's section title, beside the bar on a wide page and above it on a phone. */
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** --- plate-redesign --- Where the bar stops: the page's header (--site-header-h), or the top of the picker's dialog (0). */
  const barStop = () => (barRef.current ? parseFloat(getComputedStyle(barRef.current).top) || 0 : 0);
  /** The visitor changed the search, the shelf or the sort: the new list is shown from its start. */
  const fromStart = useRef(false);

  const shelves = modeShelves();
  const every = shelves.flatMap((f) => f.modes);
  const total = every.length;
  const chipLabel = (id: string) => (s.has(`families.${id}`) ? s(`families.${id}`) : id.charAt(0).toUpperCase() + id.slice(1));
  const heading = (id: string) => (HEADING_KEYS[id] ? headings(HEADING_KEYS[id]) : chipLabel(id));
  const nameOf = (id: ModeId) => t(`${id}.name`);

  // What the search finds (best first), then the chosen shelf's part of it, then the sort.
  const q = query.trim();
  const items = (): ModeSearchItem[] => every.map((id) => ({ id, name: nameOf(id), description: t(`${id}.description`), shelf: chipLabel(shelfOf(id)), words: searchWords?.[id] }));
  const found = q ? searchModes(items(), q, locale) : every;
  const countOn = (id: ShelfId | "all") => (id === "all" ? found.length : found.filter((m) => shelfOf(m) === id).length);
  const onShelf = shelf === "all" ? found : found.filter((m) => shelfOf(m) === shelf);
  const flat = !!q || sort !== "featured";
  const listed = sort === "featured" ? onShelf : sortModes(onShelf, sort, nameOf, locale);
  const tabStop = stoodOn && listed.includes(stoodOn) ? stoodOn : current && listed.includes(current) ? current : listed[0];
  // --- lab-game-search --- (round four S3.1) the game the search names, while Mode Lab is in the list (a shelf without it hides it too)
  const labHit = q && labGames?.length && listed.includes("blueprint") ? findLabGame(labGames, q) : null;

  const changeQuery = (value: string) => {
    const next = value.slice(0, WALL_QUERY_MAX);
    if (next === query) return;
    fromStart.current = true;
    setQuery(next);
    // a search looks on the chosen shelf while something there matches, else on every shelf
    if (shelf !== "all" && next.trim() && !searchModes(items(), next, locale).some((m) => shelfOf(m) === shelf)) setShelf("all");
  };
  const clearSearch = () => {
    changeQuery("");
    inputRef.current?.focus({ preventScroll: true });
  };
  const changeShelf = (id: ShelfId | "all") => {
    if (id === shelf) return;
    fromStart.current = true;
    setShelf(id);
  };
  const changeSort = (id: ModeSort) => {
    if (id === sort) return;
    fromStart.current = true;
    setSort(id);
  };

  const pick = (id: ModeId, withLook = false) => {
    rememberRecentMode(id, current);
    // --- card-looks --- (a card of another mode brings the look its picture shows; the current mode's card, the Recent row and
    // Surprise me switch the mode as before)
    const detail: ModeId | SelectModeLook = withLook && id !== current ? { mode: id, look: cardQuery(id) } : id;
    window.dispatchEvent(new CustomEvent("jumpingballslive:select-mode", { detail }));
    onPicked?.();
  };
  // --- lab-game-search --- (round four S3.1) the picker's game card: Mode Lab with the game's look, even when Mode Lab is shown
  const pickGame = (game: LabGame) => {
    rememberRecentMode("blueprint", current);
    const detail: SelectModeLook = { mode: "blueprint", look: game.look };
    window.dispatchEvent(new CustomEvent("jumpingballslive:select-mode", { detail }));
    onPicked?.();
  };
  const surprise = () => {
    const others = every.filter((m) => m !== current);
    if (others.length) pick(others[Math.floor(Math.random() * others.length)]);
  };

  // --- mode-shelves --- the landing page: the wall's state comes from the address and this history entry after mount, follows
  // Back and Forward, and a link to a shelf clicked on this very page (the footer's)
  useEffect(() => {
    if (picker) return;
    // --- site-nav --- (a language switch shows this page again under a new history state: the old one comes handed over)
    const handed = wallHistoryOf(takeHandedState("/"));
    const read = (arriving: boolean) => {
      const state = wallStateFromSearch(window.location.search);
      const kept = wallHistory() ?? (arriving ? handed : null);
      setShelf(state.shelf);
      setSort(state.sort);
      // (an entry the wall never marked, a link of this page to "#modes" for one, keeps the search it shows)
      setQuery((shown) => (kept ? kept.q : arriving || state.query ? state.query : shown));
      return { state, seen: !!kept };
    };
    const show = (e: Event) => {
      // (the footer's links send a shelf; --- hero-shelves --- the landing row's chips, ShelfLink, send { shelf, push: true })
      const detail = (e as CustomEvent<unknown>).detail;
      const asked = typeof detail === "object" && detail !== null ? (detail as { shelf?: unknown; push?: unknown }) : { shelf: detail };
      const id = asked.shelf;
      if (typeof id !== "string" || !(MODE_SHELF_IDS as readonly string[]).includes(id)) return;
      // The wall answers (the event is cancelled), so the link that asked does not load this page a second time.
      e.preventDefault();
      // --- hero-shelves --- (C-g2 review) a link that asks for a history entry gets it here, only once the wall answers (a link
      // no wall answers is followed, and the browser makes its one entry), and before the wall scrolls, so the browser keeps
      // the scroll position the visitor left for Back. The shelf's address: the sort kept, the search left out, as the wall
      // writes it.
      if (asked.push === true) {
        try {
          const search = wallStateToSearch({ ...wallStateFromSearch(window.location.search), shelf: id as ShelfId, query: "" }, window.location.search);
          if (search !== window.location.search || window.location.hash) window.history.pushState(null, "", `${window.location.pathname}${search}`);
        } catch {
          /* an address that cannot be written: the wall still shows the shelf, and Back leaves the page as before */
        }
      }
      flushSync(() => {
        setShelf(id as ShelfId);
        setQuery("");
      });
      sectionRef.current?.scrollIntoView({ behavior: "instant" });
      // --- hero-shelves --- (C-g2 review) and focus follows to the shelf's chip: a keyboard press on a link far above the wall
      // (the landing row's, the footer's) would otherwise leave focus there, and the next Tab would scroll the page back to it.
      // (A pointer's press shows no focus ring there: the browser draws one for a keyboard's.)
      chipsRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    };
    const onPop = () => void read(false);
    const onHash = () => {
      if (window.location.hash === "#modes") setHashSeen((n) => n + 1);
    };
    const { state, seen } = read(true);
    // A link to a shelf, a sort or a search opens on the wall. Only a new entry: Back and a reload return to where the
    // visitor was, and with "#modes" in the address the browser has gone to the wall already.
    if (!seen && window.location.hash !== "#modes" && (state.shelf !== "all" || !!state.query.trim() || state.sort !== "featured")) sectionRef.current?.scrollIntoView({ behavior: "instant" });
    setAddressRead(true);
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onHash);
    window.addEventListener(SHOW_SHELF_EVENT, show);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener(SHOW_SHELF_EVENT, show);
    };
  }, [picker]);
  // ... and goes back a moment after it changes (replaceState: no history entry per letter; other parameters stay). The
  // shelf and the sort go into the address, the search into the entry's state, and "#modes" comes off the address.
  useEffect(() => {
    if (picker || !addressRead) return;
    const timer = window.setTimeout(() => {
      try {
        const search = wallStateToSearch({ shelf, query: "", sort }, window.location.search);
        const hash = window.location.hash === "#modes" ? "" : window.location.hash;
        // (an entry is marked once the wall shows anything but its default there, and then follows the search)
        const kept = wallHistory();
        const marked = kept ? kept.q === query : shelf === "all" && sort === "featured" && !query;
        if (search === window.location.search && hash === window.location.hash && marked) return;
        // (only the wall's own key: the router adds what it keeps in the state, and learns the address)
        window.history.replaceState({ [WALL_HISTORY_KEY]: { q: query } }, "", `${window.location.pathname}${search}${hash}`);
      } catch {
        /* an address that cannot be written (a browser that limits how often): the wall works without it */
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [picker, addressRead, shelf, query, sort, hashSeen]);

  // --- mode-shelves --- "/" focuses the search of the landing page, unless the visitor is typing somewhere or a dialog is open
  useEffect(() => {
    if (picker) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const at = document.activeElement;
      if (at instanceof HTMLElement && (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))) return;
      if (document.querySelector("dialog[open]")) return;
      const input = inputRef.current;
      if (!input) return;
      e.preventDefault();
      input.focus({ preventScroll: true });
      input.select();
      // (the bar is in view while the wall is: only a visitor above or below the wall is taken to it)
      const box = input.getBoundingClientRect();
      if (box.top < barStop() || box.bottom > window.innerHeight) sectionRef.current?.scrollIntoView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picker]);

  // --- mode-shelves --- the picker: what its dialog focuses
  useEffect(() => {
    if (!picker || !focusRef) return;
    const touch = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    const card = current ? sectionRef.current?.querySelector<HTMLElement>(`[data-mode-card="${current}"]`) : null;
    focusRef.current = touch ? (card ?? chipsRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? inputRef.current) : inputRef.current;
    // Read once, as the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ... where its list was scrolled to, with the current mode's card in view (after the dialog has opened: next frame)
  useEffect(() => {
    if (!picker) return;
    const section = sectionRef.current;
    const scroller = section ? scrollerOf(section) : null;
    if (!section || !scroller) return;
    const frame = window.requestAnimationFrame(() => {
      if (pickerMemory.scrollTop !== null) scroller.scrollTop = pickerMemory.scrollTop;
      const card = current ? section.querySelector<HTMLElement>(`[data-mode-card="${current}"]`) : null;
      if (!card) return;
      const box = card.getBoundingClientRect();
      const top = barRef.current?.getBoundingClientRect().bottom ?? scroller.getBoundingClientRect().top;
      if (box.top < top || box.bottom > scroller.getBoundingClientRect().bottom) card.scrollIntoView({ block: "center" });
    });
    const onScroll = () => {
      pickerMemory.scrollTop = scroller.scrollTop;
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
    };
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!picker) return;
    pickerMemory.shelf = shelf;
    pickerMemory.sort = sort;
  }, [picker, shelf, sort]);

  // --- mode-shelves --- a list the visitor just changed starts right under the bar: someone deep in the wall who types a
  // search would otherwise look at the end of a shorter list, or past it, with the bar gone. Only then: the state read from
  // the address leaves the scroll position alone, so Back returns to the card a visitor left from.
  useEffect(() => {
    if (!fromStart.current) return;
    fromStart.current = false;
    const start = startRef.current;
    const bar = barRef.current;
    if (!start || !bar) return;
    const scroller = picker ? scrollerOf(start) : null;
    // (--- plate-redesign --- beside the bar, on a wide page, stands the section's title: both come to rest 24 px under the header,
    // so the title is whole. On a phone the title is above, out of view, and the bar rests on the header)
    const beside = (titleRef.current?.getBoundingClientRect().right ?? Infinity) <= bar.getBoundingClientRect().left;
    const under = (scroller ? scroller.getBoundingClientRect().top : barStop() + (beside ? 24 : 0)) + bar.getBoundingClientRect().height;
    const delta = start.getBoundingClientRect().top - under;
    if (delta >= -1) return;
    if (scroller) scroller.scrollTop += delta;
    else window.scrollBy({ top: delta, behavior: "instant" });
  }, [picker, query, shelf, sort]);

  // --- mode-shelves --- the chips scroll sideways when they do not fit: a fade on the right says there are more
  useEffect(() => {
    const row = chipsRef.current;
    if (!row) return;
    const update = () => setChipsFade(row.scrollWidth - row.clientWidth - row.scrollLeft > 4);
    update();
    row.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(row);
    return () => {
      row.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [locale]);

  // ... and the pressed chip is in view in its row (a shelf from the address or the picker's memory may sit past the edge), clear of
  // the fade (--- plate-redesign --- 48 px at the right: a tapped chip half under it was a black box that faded away)
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip) return;
    const box = chip.getBoundingClientRect();
    const frame = row.getBoundingClientRect();
    if (box.left < frame.left + 16 || box.right > frame.right - 48) row.scrollLeft += box.left - frame.left - (frame.width - box.width) / 2;
  }, [shelf]);

  /**
   * Where an arrow key leads from a card of the picker: the cards in reading order, a row being the cards at one height.
   * (--- lab-game-search --- S3 review: the game a search names is the first of them, so the arrows lead back to it too)
   */
  const moveFrom = (from: HTMLElement, key: string): HTMLElement | "search" | null => {
    const cards = Array.from(sectionRef.current?.querySelectorAll<HTMLElement>("[data-lab-game], [data-mode-card]") ?? []);
    const index = cards.indexOf(from);
    if (index < 0) return null;
    if (key === "ArrowRight") return cards[index + 1] ?? null;
    if (key === "ArrowLeft") return cards[index - 1] ?? null;
    if (key === "Home") return cards[0];
    if (key === "End") return cards[cards.length - 1];
    const here = from.getBoundingClientRect();
    const down = key === "ArrowDown";
    const away = cards.map((el) => ({ el, box: el.getBoundingClientRect() })).map((c) => ({ ...c, dy: down ? c.box.top - here.top : here.top - c.box.top })).filter((c) => c.dy > 8);
    if (!away.length) return down ? null : "search";
    const nearest = Math.min(...away.map((c) => c.dy));
    return away.filter((c) => c.dy < nearest + 8).reduce((a, b) => (Math.abs(b.box.left - here.left) < Math.abs(a.box.left - here.left) ? b : a)).el;
  };
  const onCardKey = (e: KeyboardEvent<HTMLDivElement>, id: ModeId) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(id, true); // --- card-looks ---
      return;
    }
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    const to = moveFrom(e.currentTarget, e.key);
    if (!to) return;
    e.preventDefault();
    if (to === "search") inputRef.current?.focus();
    else to.focus();
  };
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // (--- lab-game-search --- the game a search names leads: Enter opens it, the picker's down arrow goes to it)
    const first = () => sectionRef.current?.querySelector<HTMLElement>("[data-lab-game]") ?? sectionRef.current?.querySelector<HTMLElement>("[data-mode-card]");
    if (e.key === "Enter" && q) {
      e.preventDefault();
      // On a touch screen the keyboard's key says "Search": it closes the keyboard and the list stays.
      if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) e.currentTarget.blur();
      // With a mouse and keys, the best match: the link opens the studio, the picker's card switches the mode.
      else first()?.click();
    } else if (e.key === "ArrowDown" && interactive) {
      e.preventDefault();
      (sectionRef.current?.querySelector<HTMLElement>("[data-lab-game]") ?? sectionRef.current?.querySelector<HTMLElement>('[data-mode-card][tabindex="0"]') ?? first())?.focus();
    } else if (e.key === "Escape" && query) {
      // Esc empties a search first (in the picker too: the dialog closes on the next one)
      e.preventDefault();
      changeQuery("");
    }
  };
  // --- picker-keys --- (round two C1) in the picker, a letter typed away from its search field (on a card, a shelf chip or a
  // Recent button: on a touch screen the dialog opens on the current card) goes into the search, as the visitor meant, and "/"
  // takes the focus there, as on the landing page. Space and Enter still press what has the focus, and the arrows still move
  const onPickerKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.nativeEvent.isComposing) return;
    const at = e.target as HTMLElement;
    const input = inputRef.current;
    if (!input || at === input || at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) return;
    e.preventDefault();
    if (e.key !== "/") changeQuery(query + e.key);
    input.focus({ preventScroll: true });
  };

  // --- plate-redesign --- the picker's row: the name, one sentence and, at the end, a word where one is due (the mode that plays
  // now, a new one, and in a flat list the family). The current mode's row stands on surface-2; the pointer underlines the name.
  // (its sentence is never clamped: tests/copyStyle.test.ts bounds it, and the smoke test measures every row on a phone)
  const pickerRow = ({ name, text, word, wordTestId, heading: Heading }: { name: string; text: string; word?: string; wordTestId?: string; heading: "h3" | "h4" }) => (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <Heading className="picker-row-name">{name}</Heading>
        {word && (
          <span className="shrink-0 text-sm text-ink-3" data-testid={wordTestId}>
            {word}
          </span>
        )}
      </div>
      <p className="picker-row-text" data-poster-description="">
        {text}
      </p>
    </>
  );

  const card = (id: ModeId, headingLevel: "h3" | "h4") => {
    const isCurrent = current === id;
    const isNew = !isCurrent && isNewMode(id, BUILD_VERSION);
    // (a row the keyboard moves to stops clear of the bar)
    return (
      <div key={id} role="button" tabIndex={id === tabStop ? 0 : -1} aria-pressed={isCurrent} data-mode-card={id} className="picker-row" {...pointAt(id)} onClick={() => pick(id, true) /* --- card-looks --- */} onKeyDown={(e) => onCardKey(e, id)} onFocus={() => (setStoodOn(id), focusAt(id))}>
        {pickerRow({ name: nameOf(id), text: pageLine(locale, t(`${id}.description`)) /* --- polish-spacing --- */, word: isCurrent ? s("modesWall.current") : isNew ? s("modesWall.new") : flat ? chipLabel(shelfOf(id)) : undefined, wordTestId: isNew ? "mode-new" : undefined, heading: headingLevel })}
      </div>
    );
  };

  // --- plate-redesign --- the landing page's row: the name is the link to the studio and covers the row; at its end the way to
  // the mode's page (--- mode-pages --- Lane E, E3: a link cannot hold another, so the two are siblings)
  const row = (id: ModeId) => {
    const name = nameOf(id);
    return (
      <li key={id} className="wall-row" {...pointAt(id)}>
        <div className="flex items-start gap-2">
          <Link
            href={cardHref(id) /* --- card-looks --- */}
            data-mode-card={id}
            className="wall-row-name"
            onFocus={() => focusAt(id)}
            onClick={(e) => {
              rememberRecentMode(id);
              playOnArrivalClick(e, cardHref(id)); // --- play-on-arrival --- (round two C2) the run plays as the studio opens
              pendingClick(e); // --- link-pending --- (round four S1.3) the row dims until the studio arrives
            }}
          >
            {name}
          </Link>
          {isNewMode(id, BUILD_VERSION) && (
            <span className="shrink-0 text-sm leading-[1.6] text-ink-3" data-testid="mode-new">
              {s("modesWall.new")}
            </span>
          )}
          <Link
            href={modePagePath(id)}
            aria-label={s("modesWall.about", { name })}
            title={s("modesWall.about", { name })}
            className="wall-info" /* --- html-room --- (round four S1.1) the class strings of 50 info links, once in globals.css */
            data-mode-info={id}
            onFocus={() => focusAt(id)}
          >
            {/* --- icon-mask --- (Q6) one span painted through the wall's one info mask, not 50 inline <svg> copies */}
            <MaskIcon name="info" className="h-4 w-4" />
          </Link>
        </div>
        <p className="wall-row-text" data-poster-description="">
          {pageLine(locale, t(`${id}.description`)) /* --- polish-spacing --- */}
        </p>
      </li>
    );
  };

  // --- lab-game-search --- (round four S3.1) the row of the game a search names, ahead of the modes it found (the landing page)
  const labRow = (game: LabGame) => {
    const href = `/simulator?${game.look}`;
    return (
      <li key={`lab-${game.id}`} className="wall-row" {...pointAt("lab")}>
        <div className="flex items-start gap-2">
          <Link
            href={href}
            data-lab-game={game.id}
            className="wall-row-name"
            onFocus={() => focusAt("lab")}
            onClick={(e) => {
              rememberRecentMode("blueprint");
              playOnArrivalClick(e, href); // --- play-on-arrival --- the game plays as the studio opens
              pendingClick(e); // --- link-pending --- the row dims until the studio arrives
            }}
          >
            {game.name}
          </Link>
          <span className="shrink-0 text-sm leading-[1.6] text-ink-3">{nameOf("blueprint")}</span>
        </div>
        <p className="wall-row-text">{pageLine(locale, closedLine(game.line))}</p>
      </li>
    );
  };

  // --- lab-game-search --- (round four S3.1) the picker's row of the game a search names, ahead of the modes it found
  const labCard = (game: LabGame) => {
    const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pickGame(game);
        return;
      }
      // (the modes' cards are its neighbours, as they are each other's: the arrows lead there, or back up to the search)
      if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      const to = moveFrom(e.currentTarget, e.key);
      if (!to) return;
      e.preventDefault();
      if (to === "search") inputRef.current?.focus();
      else to.focus();
    };
    return (
      <div key={`lab-${game.id}`} role="button" tabIndex={0} data-lab-game={game.id} className="picker-row" {...pointAt("lab")} onFocus={() => focusAt("lab")} onClick={() => pickGame(game)} onKeyDown={onKey}>
        {pickerRow({ name: game.name, text: pageLine(locale, closedLine(game.line)), word: nameOf("blueprint"), heading: "h3" })}
      </div>
    );
  };

  const chips = (
    <div ref={chipsRef} onFocus={(e) => showFocusInRow(e, chipsRef.current) /* --- plate-redesign --- (AX1-12) */} className={cx("-mx-4 mt-2 flex overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", picker ? "sm:-ml-6 sm:-mr-1 sm:pl-6 sm:pr-1" : "sm:-mx-1 sm:px-1" /* --- plate-redesign --- (4 px for the first and the last chip's focus ring, which the row would cut off) */, chipsFade && "[mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)]")}>
      {picker && surpriseLabel && (
        <Button size="sm" onClick={surprise} aria-label={surpriseLabel} title={surpriseLabel} data-testid="modes-surprise-chip" className="mr-2 w-8 shrink-0 px-0 sm:hidden [@media(pointer:coarse)]:w-11">
          <IconShuffle size={16} />
        </Button>
      )}
      <div role="group" aria-label={s("modesWall.filterLabel")} className="flex gap-2">
        <Chip pressed={shelf === "all"} onClick={() => changeShelf("all")} count={countOn("all")}>
          {s("modesWall.all")}
        </Chip>
        {shelves.map((f) => (
          <Chip key={f.id} pressed={shelf === f.id} onClick={() => changeShelf(f.id)} count={countOn(f.id)} disabled={!!q && shelf !== f.id && countOn(f.id) === 0} className="disabled:cursor-not-allowed disabled:opacity-40">
            {chipLabel(f.id)}
          </Chip>
        ))}
      </div>
    </div>
  );

  const shownRecent = picker && !q ? recent.filter((id) => id !== current && every.includes(id)) : [];
  // --- mode-shelves --- the picker's last picks, in the bar under the chips: one row that scrolls sideways, in view wherever
  // the list is scrolled to (the picker opens on the current mode's card, which may be far down)
  // --- plate-redesign --- names as text links after the word, with no pictures of their own (4 px round the names for the focus
  // ring, which a row that scrolls cuts off)
  const recentRow = shownRecent.length > 0 && (
    <div onFocus={(e) => showFocusInRow(e, e.currentTarget)} className="-mx-4 -mb-1 flex items-center gap-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-ml-6 sm:-mr-1 sm:pl-6 sm:pr-1 [&::-webkit-scrollbar]:hidden" data-testid="modes-recent">
      <span className="shrink-0 text-sm text-ink-3">{s("modesWall.recent")}</span>
      {shownRecent.map((id) => (
        <button key={id} type="button" onClick={() => pick(id)} className="text-link inline-flex h-8 shrink-0 cursor-pointer items-center text-sm whitespace-nowrap [@media(pointer:coarse)]:h-11">
          {nameOf(id)}
        </button>
      ))}
    </div>
  );

  // --- mode-shelves --- the bar: sticky under the header on the page (--- plate-redesign --- 56 or 64 px high: --site-header-h),
  // at the top of the dialog's body in the picker.
  // On a screen under 500 px high it is not sticky: a phone held sideways would have under 220 px left for the cards.
  const bar = (
    <div ref={barRef} data-testid="modes-bar" className={cx("sticky z-30 border-b border-line [@media(max-height:500px)]:static", picker ? "top-0 -mx-4 -mt-4 bg-surface-1 px-4 pb-2 pt-4 sm:-ml-6 sm:-mt-6 sm:mr-0 sm:pl-6 sm:pr-0 sm:pt-6 sm:max-lg:-mr-6 sm:max-lg:pr-6 lg:-mr-3 lg:pr-3" : "top-[var(--site-header-h)] -mx-4 bg-bg px-4 py-2 sm:mx-0 sm:px-0")}>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          {/* (the picker on a phone leaves the glass out: its field is 150 px wide at 360 px, and the placeholder says what it is) */}
          <IconSearch size={16} className={cx("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3", picker && "hidden sm:block")} />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={onSearchKey}
            aria-label={s("modesWall.search")}
            placeholder={s("modesWall.search")}
            autoComplete="off"
            spellCheck={false}
            data-testid="modes-search"
            // (16 px text on a touch screen: a phone's browser zooms the page into a field with smaller text)
            className={cx(inputClass, "[&::-webkit-search-cancel-button]:appearance-none [@media(pointer:coarse)]:text-base", picker ? "pl-3 sm:pl-9" : "pl-9", query ? "pr-10" : picker ? "pr-3" : "pr-3 [@media(pointer:fine)]:pr-10")}
          />
          {query ? (
            <button
              type="button"
              onClick={clearSearch}
              aria-label={s("modesWall.clear")}
              className="absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink cursor-pointer [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
            >
              <IconClose size={14} />
            </button>
          ) : (
            !picker && (
              <span aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 [@media(pointer:fine)]:block">
                <Kbd>/</Kbd>
              </span>
            )
          )}
        </div>
        <label className="ml-auto flex shrink-0 items-center gap-2">
          <span className="sr-only text-sm text-ink-3 sm:not-sr-only">{s("modesWall.sortLabel")}</span>
          <select
            value={sort}
            onChange={(e) => changeSort(e.target.value as ModeSort)}
            data-testid="modes-sort"
            style={{ backgroundImage: picker ? SORT_ARROW_PLATE : SORT_ARROW_PAPER, backgroundSize: "16px 16px", backgroundPosition: "right 8px center" }}
            className="h-9 appearance-none rounded-md border border-line-strong bg-transparent bg-no-repeat pl-3 pr-8 text-md text-ink transition-colors duration-150 hover:border-ink focus:border-ink cursor-pointer [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:text-base"
          >
            {MODE_SORT_IDS.map((id) => (
              <option key={id} value={id}>
                {s(`modesWall.sort.${id}`)}
              </option>
            ))}
          </select>
        </label>
        {/* (from 640 px: on a phone the search needs the room, and the random pick leads the chip row) */}
        {picker && surpriseLabel && (
          <Button onClick={surprise} data-testid="modes-surprise" className="h-9 max-sm:hidden">
            {surpriseLabel}
          </Button>
        )}
      </div>
      {chips}
      {recentRow}
    </div>
  );

  // --- mode-shelves --- what a search found, said aloud too; with nothing found, the way back (--- plate-redesign --- on the
  // list's own first line, flush left as everything on the page: the sentence and a text link)
  const foundLine = (
    <div className={q ? (listed.length ? "mt-4" : "mt-4 flex flex-col items-start gap-x-6 gap-y-2 sm:flex-row sm:items-baseline") : "sr-only"}>
      <p aria-live="polite" data-testid="modes-found" className={listed.length ? "text-sm text-ink-3" : "min-w-0 break-words text-base text-ink-2"}>
        {q ? (listed.length ? s("modesWall.found", { count: listed.length }) : s("modesWall.empty", { query: q })) : ""}
      </p>
      {q && listed.length === 0 && (
        <button type="button" onClick={clearSearch} className="text-link inline-flex shrink-0 cursor-pointer items-center text-base font-medium [@media(pointer:coarse)]:min-h-11">
          {s("modesWall.clear")}
        </button>
      )}
    </div>
  );

  // --- plate-redesign --- the side plate, on the landing page and in the picker, from 1024 px: the row under the pointer or the
  // focus while it is listed, else the first row (in the picker the mode that plays now, while it is listed)
  // --- lab-game-search --- (a search that names a game: the game leads the list, so the plate is the game's until another
  // row is pointed at. Its gallery picture, or the studio's mode glyph for a game with no look: never another game's picture.)
  const sidePlate = (className: string) => {
    const onMode = pointed && pointed !== "lab" && listed.includes(pointed) ? pointed : null;
    const game = flat && labHit && !onMode ? labHit : null;
    const plate = game ? null : (onMode ?? (picker && current && listed.includes(current) ? current : listed[0]));
    if (!plate && !game) return null;
    const image = game ? game.image : `/modes/${plate}.webp`;
    const name = game ? game.name : nameOf(plate as ModeId);
    return (
      <figure className={className} data-testid="modes-plate">
        <div className="grid aspect-square place-items-center bg-plate text-white/60">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetPath(image)} alt={t("previewAlt", { name }) /* --- review fix (ui-i18n) --- */} loading="lazy" decoding="async" width={480} height={480} className="h-full w-full object-cover" />
          ) : (
            <IconGrid size={32} />
          )}
        </div>
        <figcaption className="type-caption mt-2.5 text-ink-2">
          {/* (a family of one mode carries the mode's name: said once) */}
          <b className="font-semibold text-ink">{name}.</b> {game ? nameOf("blueprint") : chipLabel(shelfOf(plate as ModeId)) !== name && chipLabel(shelfOf(plate as ModeId))}
        </figcaption>
      </figure>
    );
  };

  if (!picker) {
    // --- plate-redesign --- the landing page's index: a family is its heading on an ink rule and its rows
    const family = ({ id, modes }: (typeof shelves)[number]) => (
      // (between 640 and 1023 px the two columns hold whole families too: no row starts a column away from its heading)
      <div key={id} className="mb-7 sm:max-lg:break-inside-avoid">
        <h3 className="wall-family">
          {heading(id)}
          <span aria-hidden="true" className="num">
            {modes.length}
          </span>
        </h3>
        <ul>{modes.map(row)}</ul>
      </div>
    );
    const shown = shelves.filter((f) => shelf === "all" || f.id === shelf);
    const flow = "gap-x-6 sm:columns-2 lg:columns-3";
    return (
      <section ref={sectionRef} id="modes" aria-labelledby="modes-title" className="scroll-mt-[var(--site-header-h)] border-b border-line">
        {/* --- icon-mask --- the info links' mask, once */}
        <MaskIconStyle icons={["info"]} />
        <div className="site-container home-section">
          <div className="home-side">
            <h2 ref={titleRef} id="modes-title" className="type-h2 text-ink">
              {headings("modes")}
            </h2>
            <p className="home-side-text">{s("modesWall.intro", { count: total })}</p>
            <Link href="/modes" className="home-side-link">
              {s("modesWall.browse")}
              <IconArrowRight size={16} />
            </Link>
            {sidePlate("sticky top-[calc(var(--site-header-h)+1.5rem)] mt-7 hidden lg:block")}
          </div>
          <div className="home-main">
            {bar}
            <div ref={startRef} />
            {foundLine}
            <div className="mt-7">
              {flat ? (
                <ul className={flow}>
                  {labHit && labRow(labHit) /* --- lab-game-search --- (a search: the game first) */}
                  {listed.map(row)}
                </ul>
              ) : shown.length === 1 ? (
                <div>
                  <h3 className="wall-family">
                    {heading(shown[0].id)}
                    <span aria-hidden="true" className="num">
                      {shown[0].modes.length}
                    </span>
                  </h3>
                  <ul className={flow}>{shown[0].modes.map(row)}</ul>
                </div>
              ) : (
                // (below 1024 px the three columns' boxes are not drawn: the families flow in two columns, on a phone in one)
                <div className="gap-x-6 sm:columns-2 lg:grid lg:columns-auto lg:grid-cols-3 lg:items-start">
                  {packColumns(shown, 3).map((column) => (
                    <div key={column[0].id} className="contents lg:block">
                      {column.map(family)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // The picker. --- plate-redesign --- One column of ruled rows under the families' headings, with the plate of the row in
  // focus beside it from 1024 px; a search or a sort shows the rows alone, in one flat list. Below 1024 px the rows have the
  // dialog's whole width and there is no plate.
  return (
    <section ref={sectionRef} id="modes" aria-label={s("studio.modePicker")} onKeyDown={onPickerKey /* --- picker-keys --- */} className="p-4 sm:p-6 lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-x-8">
      <div className="min-w-0">
        {bar}
        <div ref={startRef} />
        {foundLine}
        {flat ? (
          <div className="mt-3">
            {labHit && labCard(labHit) /* --- lab-game-search --- (a search: the game first) */}
            {listed.map((m) => card(m, "h3"))}
          </div>
        ) : (
          shelves
            .filter((f) => shelf === "all" || f.id === shelf)
            .map(({ id, modes }) => (
              <div key={id} className="mt-7">
                <h3 className="wall-family">
                  {heading(id)}
                  <span aria-hidden="true" className="num">
                    {modes.length}
                  </span>
                </h3>
                {modes.map((m) => card(m, "h4"))}
              </div>
            ))
        )}
      </div>
      {sidePlate("sticky top-6 hidden lg:block")}
    </section>
  );
}
