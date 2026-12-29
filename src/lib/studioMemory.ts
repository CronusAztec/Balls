import { defaultSettings, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { LAST_STUDIO_KEY, studioQueryOf } from "@/lib/lastStudio"; // --- last-studio ---
import { startQuery } from "@/lib/studioLooks"; // --- plate-redesign ---

/*
 * --- panel-basics --- What the studio remembers for a visitor, pure (Controls.tsx holds the React side):
 *  - the undo history: snapshots of the settings, one per pause in the visitor's changes, restored within one mode;
 *  - the last studio address: the query of the studio's last address, kept in this browser only, so a visit to the bare
 *    studio address can offer to continue where the last one left off. It is offered, never applied on its own: a bare
 *    link opens the defaults, as shared links and tests expect.
 * Storage is a convenience: every read and write is in a try/catch, and a missing, blocked or damaged store reads empty.
 */

/** The most snapshots the undo history keeps. */
export const UNDO_LIMIT = 50;

/** How long the settings must rest after a change before it becomes one step of the history (ms). */
export const UNDO_SETTLE_MS = 400;

/**
 * The patch that brings `current` back to `snapshot` through the page's own update path: every field that differs, the
 * mode left out (a mode switch builds its own settings: the history is cleared there). Null when there is nothing to
 * restore or the snapshot belongs to another mode.
 */
export function undoPatch(snapshot: SimulatorSettings, current: SimulatorSettings): Partial<SimulatorSettings> | null {
  if (snapshot.mode !== current.mode) return null;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(snapshot) as (keyof SimulatorSettings)[]) {
    if (key === "mode") continue;
    const before = snapshot[key];
    const now = current[key];
    if (before === now) continue;
    if (typeof before === "object" && before !== null && JSON.stringify(before) === JSON.stringify(now)) continue;
    patch[key] = before;
  }
  return Object.keys(patch).length > 0 ? (patch as Partial<SimulatorSettings>) : null;
}

/** The history with `snapshot` as its newest step, at most UNDO_LIMIT long (the oldest steps go first). */
export function pushUndo(history: readonly SimulatorSettings[], snapshot: SimulatorSettings): SimulatorSettings[] {
  const next = [...history, snapshot];
  return next.length > UNDO_LIMIT ? next.slice(next.length - UNDO_LIMIT) : next;
}

/** Whether a keyboard event's target is a field that keeps Ctrl/Cmd+Z for its own text (a range or a button does not). */
export function typesText(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== "function") return false;
  const el = target as HTMLElement;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const type = ((el as HTMLInputElement).type || "text").toLowerCase();
  return !["range", "checkbox", "radio", "button", "submit", "reset", "color", "file", "image"].includes(type);
}

/**
 * --- studio-play --- Whether Space on a keyboard event's target presses that control itself (a button, a link, a switch,
 * a tab, a summary): the page's Space shortcut (start, pause, resume) leaves it to the browser then.
 */
export function pressesItself(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== "function") return false;
  return !!(target as Element).closest('button, a[href], summary, [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"], [role="option"], [role="slider"]');
}

// --- last-studio --- (round four S3.2) The last address's key, its length cap and its two readers moved to lib/lastStudio.ts, which
// the landing page's Continue reads without the settings; they are re-exported here, so the studio's callers stay as they were.
export { LAST_STUDIO_KEY, LAST_STUDIO_MAX, studioQueryMode, studioQueryOf } from "@/lib/lastStudio";

type Store = Pick<Storage, "getItem" | "setItem">;
const store = (): Store | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

/**
 * --- review fix (panel-basics) --- Whether a query is the one the studio writes for a bare arrival (the default mode with
 * its defaults, nothing else): after a reload or Back that address is no longer bare, and it must not replace the last
 * visit, nor be offered as one (it opens what the bare address opens).
 */
// --- plate-redesign --- (a bare arrival opens the start look, which the page writes into its address: one reload of the bare
// studio replaced the last visit with it. The link base stays a bare address too)
export function isBareStudioQuery(query: string): boolean {
  bareQueries ??= [settingsToSearchParams(defaultSettings()).toString(), startQuery(defaultSettings().mode)].map((bare) => `?${bare}`);
  return bareQueries.includes(query);
}
let bareQueries: string[] | undefined;

/** Remembers the studio's address query (only one worth offering: a bare address never wipes the last one). */
export function rememberStudioQuery(search: string): void {
  const query = studioQueryOf(search);
  if (!query || isBareStudioQuery(query)) return;
  try {
    store()?.setItem(LAST_STUDIO_KEY, query);
  } catch {
    /* a blocked or full store: nothing is remembered */
  }
}

/** The remembered query, or null (none, unreadable, damaged). */
export function readStudioQuery(): string | null {
  try {
    const query = studioQueryOf(store()?.getItem(LAST_STUDIO_KEY));
    return query && !isBareStudioQuery(query) ? query : null;
  } catch {
    return null;
  }
}
