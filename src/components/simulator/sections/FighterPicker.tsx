"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import Dialog from "@/components/ui/Dialog";
import { useMediaQuery } from "@/components/ui/useMediaQuery";
import { chipBtn, type Translate } from "../ControlPrimitives";
import { cx } from "@/components/ui/cx";
import { FL_RANDOM, flRandomToken, isFlSlotValue, parseFlRandom } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_CONFERENCE_IDS, FL_ROSTER, customFightersVersion, subscribeCustomFighters, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { flTypeAhead, searchFighters } from "@/lib/physics/modes/fightLeagueSearch";
import { drawFighterStill } from "../fightLeague/houseBodies";
import { FL_GROUP_IDS, FL_GROUP_LABELS, flGroupFighters, flGroupOfValue, flGroupRandoms, flWeaponWords, type FlGroup } from "./fightLeaguePanel";

/*
 * --- fight-panel --- The fighter picker of one slot of the Fight League block: a cell with the fighter drawn as the clip draws it
 * (its body, mark, crest and weapon: `drawFighterStill()`), its name, its weapon and its ability (data-testid
 * fl-fighter-<slot>), opening a dialog – near the top on wide screens, a bottom sheet on phones; the native <dialog> keeps the
 * focus inside, closes with Escape and gives the focus back to the cell – with
 *   - one search field (fl-picker-search) over names, weapons and abilities (short names, ids, sources, divisions and the
 *     fighter's sentence too), without regard to case, accents or the Polish ł, ranked by
 *     lib/physics/modes/fightLeagueSearch.ts; it searches the whole roster,
 *   - the seven groups of ./fightLeaguePanel.ts and All (fl-picker-tab-<group>, fl-picker-tab-all), opening on the chosen
 *     fighter's group, at the chosen fighter,
 *   - three drawn fighters a row (fl-picker-tile-<value>), then the group's random picks, which write the slot tokens
 *     ('Random · any' = random, 'Random · Comics A' = random:marvel, 'Random · Anime' = random:anime),
 *   - a Recent row: the last 8 picks (localStorage, inside try/catch: without storage the row is simply empty).
 * Keys: the arrows move through the grid (the focus stays in the search field: aria-activedescendant), Enter picks, Escape
 * closes; typing searches; on a group, typing jumps to its first fighter whose name starts with the letters (type-ahead).
 */

const RECENT_KEY = "fl-picker-recent";
const RECENT_MAX = 8;

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((v): v is string => isFlSlotValue(v)).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function pushRecent(value: string) {
  try {
    const list = [value, ...readRecent().filter((v) => v !== value)].slice(0, RECENT_MAX);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* no storage: the row stays empty */
  }
}

type Tab = "all" | FlGroup;

/** A tile: a fighter, or a random token (any, a division, a conference). */
interface Item {
  value: string;
  row: FlFighterRow | null;
  label: string;
}

/** A fighter's body as a CSS ball (`size` px): the body colour, the accent as a ring; "?" for random. --- plate-redesign --- Flat, as the clip's house look draws a fighter. */
function MiniBall({ row, size = 28 }: { row: FlFighterRow | null; size?: number }) {
  if (!row) {
    return (
      <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-dashed border-line-strong bg-surface-2 font-semibold text-ink-2" style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}>
        ?
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        background: row.body,
        boxShadow: `inset 0 0 0 ${Math.max(2, Math.round(size / 9))}px ${row.accent}`,
      }}
    />
  );
}

/** A fighter drawn as the clip draws it, `size` px square (`flip`: its weapon to the left; `fluid`: as wide as its box, sharp up to `size`); a "?" for a random pick. */
export function FighterStill({ row, size, flip = false, fluid = false }: { row: FlFighterRow | null; size: number; flip?: boolean; fluid?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = row && canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(flip ? -dpr : dpr, 0, 0, dpr, flip ? canvas.width : 0, 0);
    drawFighterStill(ctx, row, size);
  }, [row, size, flip]);
  const box = fluid ? { width: "100%", aspectRatio: "1" } : { width: size, height: size };
  if (!row) {
    return (
      <span aria-hidden="true" className="flex shrink-0 items-center justify-center" style={box}>
        <span className="flex items-center justify-center rounded-full border border-dashed border-line-strong font-semibold text-ink-2" style={{ width: Math.round(size * 0.46), height: Math.round(size * 0.46), fontSize: Math.round(size * 0.22) }}>
          ?
        </span>
      </span>
    );
  }
  return <canvas ref={ref} aria-hidden="true" className="block shrink-0" style={box} />;
}

/** The name of a random pick ("Random · Anime"), and the words for what a fighter carries. */
export function useFighterWords(t: Translate) {
  const fl = useTranslations("FightLeague");
  const token = (value: string): string => {
    const scope = parseFlRandom(value);
    if (!scope || scope.kind === "any") return t("flPickerRandomAny");
    return scope.kind === "division" ? t("flPickerRandomDivision", { division: fl(`division_${scope.id}`) }) : t("flPickerRandomConference", { conference: fl(`conference_${scope.id}`) });
  };
  const weapons = (row: FlFighterRow) => flWeaponWords(row).map((id) => fl(`weapon_${id}`));
  return { token, weapons, name: (value: string) => FL_BY_ID.get(value)?.name ?? token(value) };
}

export interface FighterPickerProps {
  /** The Controls translator. */
  t: Translate;
  /** 0–3 (A–D). */
  slot: number;
  /** The slot's value: a fighter id or a random token. */
  value: string;
  onChange: (value: string) => void;
  /** A cell among more than two: a smaller picture, the weapon alone. */
  small?: boolean;
  /** A word under the name (the boss of a boss rush). */
  note?: string;
  className?: string;
}

export default function FighterPicker({ t, slot, value, onChange, small = false, note, className }: FighterPickerProps) {
  useSyncExternalStore(subscribeCustomFighters, customFightersVersion, () => 0); // --- custom-content --- the player's own fighters join the roster after start
  const letter = "ABCDEF"[slot] ?? "A"; // (--- fl-overhaul --- Stage 5: slots E and F)
  const [open, setOpen] = useState(false);
  const words = useFighterWords(t);
  const row = FL_BY_ID.get(value) ?? null;
  const name = words.name(value);
  const line = [note, ...(row ? [words.weapons(row)[0], ...(small ? [] : [row.ability.name])] : [])].filter(Boolean).join(", ");
  return (
    <>
      <button
        type="button"
        id={`fl-fighter-${slot}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        // --- site-nav --- the name starts with what the button shows (the fighter, its weapon), then says what it does: a
        // voice user says what they see
        aria-label={`${[name, line].filter(Boolean).join(" ")}. ${t("flPickerOpen", { slot: letter })}`}
        data-testid={`fl-fighter-${letter}`}
        data-value={value}
        className={cx("flex min-w-0 cursor-pointer flex-col items-center rounded-md border border-line bg-bg px-2 text-center transition-colors duration-150 hover:border-ink", small ? "pt-1 pb-2" : "pt-2 pb-3", className)}
      >
        <FighterStill row={row} size={small ? 64 : 96} />
        <span className={cx("mt-1 max-w-full font-semibold text-ink [overflow-wrap:anywhere]", small ? "text-sm leading-tight" : "text-base leading-tight")}>{name}</span>
        {line && <span className="first-letter:uppercase mt-0.5 max-w-full text-xs leading-snug text-ink-3">{line}</span>}
      </button>
      {open && (
        <PickerDialog
          t={t}
          letter={letter}
          value={value}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            pushRecent(v);
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Fighters a row, on every screen. */
const COLS = 3;

function PickerDialog({ t, letter, value, onClose, onPick }: { t: Translate; letter: string; value: string; onClose: () => void; onPick: (value: string) => void }) {
  const fl = useTranslations("FightLeague");
  const customVersion = useSyncExternalStore(subscribeCustomFighters, customFightersVersion, () => 0); // --- custom-content ---
  const wide = useMediaQuery("(min-width: 640px)");
  const words = useFighterWords(t);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>(() => flGroupOfValue(value));
  const [index, setIndex] = useState(0);
  // (the dialog renders only after a click, never in the static HTML: storage is read at once)
  const [recent] = useState<string[]>(readRecent);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const listId = `${id}-list`;

  const items = useMemo<Item[]>(() => {
    const fighter = (r: FlFighterRow): Item => ({ value: r.id, row: r, label: r.name });
    const token = (v: string): Item => ({ value: v, row: null, label: words.token(v) });
    if (query.trim()) {
      const about = (r: FlFighterRow) => (r.custom ? (r.description ?? "") : fl(`fighter_${r.id}`));
      return searchFighters(query, FL_ROSTER, { division: (d) => fl(`division_${d}`), weapon: (r) => words.weapons(r).join(" "), about }).map(fighter);
    }
    if (tab === "all") return [...flGroupFighters("all").map(fighter), token(FL_RANDOM), ...FL_CONFERENCE_IDS.map((c) => token(flRandomToken(c)))];
    return [...flGroupFighters(tab).map(fighter), ...flGroupRandoms(tab).map((v) => token(flRandomToken(v))), token(FL_RANDOM)];
    // words and fl are stable for a render's locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab, customVersion]);

  // The active tile of a new list: the slot's current value when it is in it, else the first one (state adjusted while
  // rendering, not in an effect).
  const [listOf, setListOf] = useState<Item[] | null>(null);
  if (listOf !== items) {
    setListOf(items);
    setIndex(Math.max(0, query.trim() ? 0 : items.findIndex((it) => it.value === value)));
  }

  const current = Math.min(index, Math.max(0, items.length - 1));
  // The dialog opens with the chosen fighter in the middle of the list; the keys then move the list no further than they must.
  const opened = useRef(false);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${current}"]`)?.scrollIntoView({ block: opened.current || current < COLS ? "nearest" : "center" });
    opened.current = true;
  }, [current]);
  useEffect(() => {
    document.getElementById(`${id}-tab-${tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [id, tab]);

  const move = (delta: number) => {
    if (!items.length) return;
    setIndex(Math.max(0, Math.min(items.length - 1, current + delta)));
  };
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const caretFree = !query;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(COLS);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-COLS);
    } else if (e.key === "ArrowRight" && caretFree) {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft" && caretFree) {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Home" && caretFree) {
      e.preventDefault();
      setIndex(0);
    } else if (e.key === "End" && caretFree) {
      e.preventDefault();
      setIndex(items.length - 1);
    } else if (e.key === "Escape") {
      // (a search field would only empty itself first)
      e.preventDefault();
      onClose();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = items[current];
      if (it) onPick(it.value);
    }
  };

  const tabs: Tab[] = [...FL_GROUP_IDS, "all"];
  const selectTab = (next: Tab) => {
    setQuery("");
    setTab(next);
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, at: Tab) => {
    const i = tabs.indexOf(at);
    const focusTab = (j: number) => {
      const next = tabs[(j + tabs.length) % tabs.length];
      selectTab(next);
      document.getElementById(`${id}-tab-${next}`)?.focus();
    };
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      focusTab(i + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      focusTab(i - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusTab(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusTab(tabs.length - 1);
    } else if (e.key === "Enter" && items[current]) {
      e.preventDefault();
      onPick(items[current].value);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /\S/.test(e.key)) {
      // Type-ahead: the letters typed within 0.8 s jump to the first fighter of this tab whose name starts with them.
      const now = e.timeStamp;
      typed.current = { text: now - typed.current.at < 800 ? typed.current.text + e.key : e.key, at: now };
      const rows = items.flatMap((it) => (it.row ? [it.row] : []));
      const hit = flTypeAhead(typed.current.text, rows);
      if (hit) setIndex(items.findIndex((it) => it.value === hit.id));
    }
  };

  const tabButton = (g: Tab) => {
    const on = !query.trim() && tab === g;
    return (
      <button
        key={g}
        id={`${id}-tab-${g}`}
        type="button"
        role="tab"
        aria-selected={on}
        aria-controls={listId}
        tabIndex={on || (query.trim() && g === "all") ? 0 : -1}
        onClick={() => selectTab(g)}
        onKeyDown={(e) => onTabKey(e, g)}
        data-testid={`fl-picker-tab-${g}`}
        className={cx(chipBtn(on), "min-h-9 shrink-0 whitespace-nowrap [@media(pointer:coarse)]:min-h-11")}
      >
        {t(g === "all" ? "flPickerAll" : FL_GROUP_LABELS[g])}
      </button>
    );
  };

  const tile = (it: Item, i: number) => {
    const on = i === current;
    return (
      <div
        key={it.value}
        id={`${id}-o${i}`}
        role="option"
        aria-selected={on}
        data-index={i}
        data-testid={`fl-picker-tile-${it.value}`}
        onMouseMove={() => setIndex(i)}
        onClick={() => onPick(it.value)}
        // --- plate-redesign --- the words of the tile the keys are on lie on the raised ground, the chosen fighter has the ink's edge
        className={cx("flex min-w-0 cursor-pointer flex-col items-center rounded-md border bg-bg pt-1 text-center", it.value === value ? "border-ink" : on ? "border-line-strong" : "border-line")}
      >
        <FighterStill row={it.row} size={80} />
        <span className={cx("flex w-full flex-1 flex-col items-center rounded-b-[3px] px-1 pt-1.5 pb-2", on && "bg-surface-3")}>
          <span className="max-w-full text-sm font-medium leading-tight text-ink [overflow-wrap:anywhere]">{it.label}</span>
          {it.row && <span className="mt-0.5 max-w-full text-xs leading-tight text-ink-3">{words.weapons(it.row)[0]}</span>}
        </span>
      </div>
    );
  };

  const recentItems = recent.map((v) => ({ value: v, row: FL_BY_ID.get(v) ?? null, label: words.name(v) }));
  return (
    <Dialog title={t("flPickerOpen", { slot: letter })} closeLabel={t("flPickerClose")} onClose={onClose} placement={wide ? "top" : "bottom"} aboveKeyboard initialFocus={inputRef} className={wide ? "h-[min(720px,calc(100dvh-24vh))] w-[min(520px,var(--dialog-room))]! max-h-none!" : "h-[min(88dvh,calc(100dvh-32px-var(--dialog-kb,0px)))] max-h-none!"} bodyClassName="flex flex-col">
      <div className="shrink-0 space-y-3 border-b border-line p-4">
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={items.length ? `${id}-o${current}` : undefined}
          aria-autocomplete="list"
          aria-label={t("flPickerSearch")}
          placeholder={t("flPickerSearch")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim()) setTab("all");
          }}
          onKeyDown={onSearchKey}
          autoComplete="off"
          spellCheck={false}
          data-testid="fl-picker-search"
          className="h-11 w-full rounded-md border border-line-strong bg-transparent px-3 text-md text-ink placeholder:text-ink-3 hover:border-ink focus:border-ink"
        />
        <div role="tablist" aria-label={t("flFighters")} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {tabs.map(tabButton)}
        </div>
        {!query.trim() && recentItems.length > 0 && (
          <div className="flex items-center gap-4 overflow-x-auto [scrollbar-width:none]" data-testid="fl-picker-recent">
            <span className="shrink-0 text-xs font-medium text-ink-3">{t("flPickerRecent")}</span>
            {recentItems.map((it) => (
              <button key={it.value} type="button" onClick={() => onPick(it.value)} title={it.label} aria-label={it.label} data-testid={`fl-picker-recent-${it.value}`} className="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 text-sm text-ink-2 hover:text-ink [@media(pointer:coarse)]:min-h-11">
                <MiniBall row={it.row} size={16} />
                <span className="max-w-24 truncate">{it.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={listRef} id={listId} role="listbox" aria-label={t("flPickerOpen", { slot: letter })} className="grid min-h-0 flex-1 auto-rows-max grid-cols-3 content-start gap-2 overflow-y-auto p-4">
        {items.length === 0 && <p className="col-span-full py-8 text-center text-sm text-ink-3">{t("flPickerEmpty")}</p>}
        {items.map(tile)}
      </div>
    </Dialog>
  );
}
