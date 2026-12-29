"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useMessages, useTranslations } from "next-intl";
import Dialog from "@/components/ui/Dialog";
import Kbd from "@/components/ui/Kbd";
import { IconChevronRight, IconClose, IconSearch } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { paletteMatches, type PaletteEntry } from "@/lib/siteDesign";
import { findLabGame, labGamesOf, type LabGame } from "@/lib/modeSearch"; // --- lab-game-search ---
import { rememberRecentMode } from "@/lib/modeRecent"; // --- lab-game-search ---
import type { SelectModeLook } from "@/lib/studioLooks"; // --- lab-game-search --- (a type only)
import { MODE_IDS, type ModeId } from "@/lib/physics/types"; // --- lab-game-search --- (S3 review) the mode left for a game

/*
 * --- site-redesign --- The studio's command palette (Cmd/Ctrl+K, or the rail's Search item): one field over every group
 * of the panel and every searchable control in them (the panel's SECTION_KEYS and labels, matched by lib/siteDesign.ts).
 * Arrow keys move, Enter opens, Esc closes; the focus stays in the field (aria-activedescendant) and returns to whatever
 * opened the palette. Choosing a control opens its group and focuses it (Controls.tsx).
 * --- mode-shelves --- Under the settings, the modes: "Change mode" (the picker) and every mode by its name and search
 * words, so "fight" or "pendulum" switches the mode from the keyboard. With nothing typed the list is the groups and
 * Change mode.
 * --- studio-fit --- Its footer also lists the page's own keys (Space and R, the footer's words), so the shortcuts are
 * seen where the keyboard is in use, not only at the bottom of the page.
 * --- lab-game-search --- (round four S3.1) A Mode Lab game's name ("last one", "cienki") is the first option, above the
 * groups, with Mode Lab's name beside it (lib/modeSearch.ts findLabGame, on the page's Blueprints messages: that language's
 * names). Enter or a click switches to Mode Lab on that game (the select-mode event with Mode Lab's card look on its blp),
 * remembers Mode Lab among the picker's recent modes and closes the palette: no entry of the panel's list, which stays as is.
 */
/** The heading an entry is listed under: the groups, the settings, then the modes (the Change mode action first). */
const listOf = (entry: PaletteEntry): "sections" | "controls" | "modes" => (entry.kind === "section" ? "sections" : entry.kind === "control" ? "controls" : "modes");

/** --- plate-redesign --- A row of the list: the dialog's whole width, on a hairline, the one Enter would open on surface-2. */
const ROW = "flex h-10 cursor-pointer items-center gap-3 border-b border-line px-4 text-md [@media(pointer:coarse)]:h-11";

export default function CommandPalette({ entries, icons, onChoose, onClose }: { entries: readonly PaletteEntry[]; icons: Record<string, ReactNode>; onChoose: (entry: PaletteEntry) => void; onClose: () => void }) {
  const t = useTranslations("SiteRedesign");
  const keys = useTranslations("Footer"); // --- studio-fit --- the page's shortcuts, in the footer's words
  const modes = useTranslations("Modes"); // --- lab-game-search --- Mode Lab's name, beside a game's
  const blueprints = (useMessages() as Record<string, unknown>).Blueprints;
  const labGames = useMemo(() => labGamesOf(blueprints), [blueprints]); // --- lab-game-search ---
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const id = useId();
  // Best first within each list, the groups above the settings (one heading each), the modes last.
  const matches = useMemo(() => {
    const ranked = paletteMatches(entries, query);
    return [...ranked.filter((e) => e.kind === "section"), ...ranked.filter((e) => e.kind === "control"), ...ranked.filter((e) => e.kind === "action"), ...ranked.filter((e) => e.kind === "mode")];
  }, [entries, query]);
  // --- lab-game-search --- the game the query names, as the first option (the list's indexes count it)
  const game = findLabGame(labGames, query);
  const lead = game ? 1 : 0;
  const total = matches.length + lead;
  const current = Math.min(index, Math.max(0, total - 1));

  const openGame = (found: LabGame) => {
    const detail: SelectModeLook = { mode: "blueprint", look: found.look };
    // (S3 review) and before it, among the recent modes, the mode it leaves, as every other pick of the palette and the picker
    // remembers it: the studio's address names that mode (Simulator.tsx mirrors the settings there, the mode always)
    const left = new URLSearchParams(window.location.search).get("mode") ?? "";
    const leaving = (MODE_IDS as readonly string[]).includes(left) ? (left as ModeId) : undefined;
    window.dispatchEvent(new CustomEvent("jumpingballslive:select-mode", { detail }));
    rememberRecentMode("blueprint", leaving);
    onClose();
  };
  const choose = (at: number) => {
    if (game && at === 0) return openGame(game);
    const entry = matches[at - lead];
    if (!entry) return;
    onChoose(entry);
  };
  const move = (delta: number) => {
    if (!total) return;
    const next = (current + delta + total) % total;
    setIndex(next);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(current);
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      onClose();
    }
  };

  let lastList: ReturnType<typeof listOf> | null = null;
  return (
    <Dialog title={t("studio.paletteTitle")} hideTitle closeLabel={t("dialog.close")} onClose={onClose} placement="top" aboveKeyboard initialFocus={inputRef} bodyClassName="flex flex-col">
      {/* --- palette-focus --- (round five sweep) the field draws no ring of its own (it is the dialog's whole head): the line
          under it turns to the ink while it has the focus, so a keyboard user sees where the typing goes */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 transition-colors duration-150 focus-within:border-ink">
        <IconSearch size={18} className="text-ink-3" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={total ? `${id}-o${current}` : undefined}
          aria-autocomplete="list"
          aria-label={t("studio.paletteTitle")}
          placeholder={t("studio.palettePlaceholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          data-no-ring=""
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink text-ellipsis placeholder:text-ink-3 outline-none"
          autoComplete="off"
          spellCheck={false}
        />
        {/* --- plate-redesign --- (a touch screen has no Esc: a close button stands in the key's place) */}
        <Kbd className="[@media(pointer:coarse)]:hidden!">Esc</Kbd>
        <button type="button" data-dialog-close="" onClick={onClose} aria-label={t("dialog.close")} className="-mr-3 hidden h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink [@media(pointer:coarse)]:inline-flex">
          <IconClose />
        </button>
      </div>
      <div ref={listRef} id={`${id}-list`} role="listbox" aria-label={t("studio.paletteTitle")} className="min-h-0 flex-1 overflow-y-auto">
        {total === 0 && <p className="px-4 py-8 text-md text-ink-2">{t("studio.paletteEmpty", { query })}</p>}
        {/* --- lab-game-search --- the game the query names, first, with no heading of its own: the groups' heading follows */}
        {game && (
          <div role="presentation">
            <div
              id={`${id}-o0`}
              role="option"
              aria-selected={current === 0}
              data-index={0}
              data-lab-game={game.id}
              onMouseMove={() => setIndex(0)}
              onClick={() => choose(0)}
              className={cx(ROW, current === 0 ? "bg-surface-2 text-ink" : "text-ink-2")}
            >
              <span className={cx("inline-flex w-5 justify-center", current === 0 ? "text-ink" : "text-ink-3")}>{icons.mode}</span>
              <span className="min-w-0 flex-1 truncate">{game.name}</span>
              <span className="max-w-[45%] shrink-0 truncate text-sm text-ink-3">{modes("blueprint.name")}</span>
              <IconChevronRight size={16} className={cx("shrink-0", current === 0 ? "text-ink-2" : "text-transparent")} />
            </div>
          </div>
        )}
        {matches.map((entry, j) => {
          const i = j + lead;
          const list = listOf(entry);
          const header = list !== lastList ? (list === "sections" ? t("studio.paletteSections") : list === "controls" ? t("studio.paletteControls") : t("footer.modes")) : null;
          lastList = list;
          const on = i === current;
          return (
            <div key={`${entry.kind}-${entry.section}-${entry.key}`} role="presentation">
              {header && (
                <p role="presentation" className="border-b border-line px-4 pb-2 pt-4 text-sm text-ink-3">
                  {header}
                </p>
              )}
              <div
                id={`${id}-o${i}`}
                role="option"
                aria-selected={on}
                data-index={i}
                onMouseMove={() => setIndex(i)}
                onClick={() => choose(i)}
                className={cx(ROW, on ? "bg-surface-2 text-ink" : "text-ink-2")}
              >
                <span className={cx("inline-flex w-5 justify-center", on ? "text-ink" : "text-ink-3")}>{icons[entry.section]}</span>
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                {entry.kind === "control" && <span className="max-w-[45%] shrink-0 truncate text-sm text-ink-3">{entry.sectionLabel}</span>}
                <IconChevronRight size={16} className={cx("shrink-0", on ? "text-ink-2" : "text-transparent")} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="hidden shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 text-xs text-ink-3 sm:flex [@media(pointer:coarse)]:hidden!" /* (the keys: not on a touch screen) */>
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          {t("studio.paletteMove")}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Enter</Kbd>
          {t("studio.paletteOpen")}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          {t("studio.paletteClose")}
        </span>
        {/* --- studio-fit --- the page's shortcuts, at the right */}
        <span role="group" className="ml-auto flex items-center gap-1.5" aria-label={keys("shortcuts")} data-testid="palette-shortcuts">
          <Kbd>Space</Kbd>
          {keys("pauseResume")}
          <Kbd className="ml-2.5">R</Kbd>
          {keys("restart")}
        </span>
      </div>
    </Dialog>
  );
}
