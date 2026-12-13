import { isAttributionParam } from "@/lib/analytics/attribution";

/*
 * --- last-studio --- (round four S3.2) The studio's last address, kept in this browser only, as the studio writes it
 * (studioMemory.ts rememberStudioQuery). The storage half lives here, apart from the undo history and the settings, so the
 * landing page's Continue (components/site/ContinueLastVisit.tsx) reads it without reaching the settings, the engine or a
 * mode (tests/perfGuards.test.ts keeps the site's client modules off them). studioMemory.ts re-exports all of it, so the
 * studio's callers stay as they were. No new stored value: the key is the studio's own, and the Privacy page names it.
 * Storage is a convenience: every read is in a try/catch, and a missing, blocked or damaged store reads empty.
 */

/** --- panel-basics --- The storage key of the studio's last address query. */
export const LAST_STUDIO_KEY = "jumpingballslive_last_studio";

/** The longest query kept (a share code can be long; past this the address is not remembered). */
export const LAST_STUDIO_MAX = 8000;

/**
 * A query worth remembering or offering, without the campaign's attribution (utm_*, gclid…: a visit it brought is not
 * brought again): a mode among its keys, short enough. Else null.
 */
export function studioQueryOf(search: string | null | undefined): string | null {
  if (typeof search !== "string" || search.length > LAST_STUDIO_MAX) return null;
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  for (const key of [...params.keys()]) if (isAttributionParam(key)) params.delete(key);
  if (!params.get("mode")) return null;
  return `?${params.toString()}`;
}

/**
 * The mode a remembered query opens (null: none). (S3 review) Only a name shaped like a mode's id (letters and digits) that is
 * no name every object answers to: a stored "?mode=toString" or "?mode=constructor" (an address once opened, which the studio
 * then corrected) passed the messages' lookup, which finds inherited names, and the landing page offered "Continue where you
 * left off · toString" or "· Object" with a picture that does not exist.
 */
export function studioQueryMode(query: string): string | null {
  try {
    const mode = new URLSearchParams(query).get("mode");
    return mode && /^[a-z][A-Za-z0-9]*$/.test(mode) && !(mode in Object.prototype) ? mode : null;
  } catch {
    return null;
  }
}

/**
 * The remembered query as studioQueryOf reads it, or null: none stored, no storage, a blocked or damaged store, or a stored
 * value that is no query with a mode (S3 review: a mode studioQueryMode takes). (The studio's own readStudioQuery also leaves
 * out the bare studio's query, which needs the settings: the studio never stores that one.)
 */
export function readLastStudio(): string | null {
  try {
    const query = studioQueryOf(window.localStorage.getItem(LAST_STUDIO_KEY));
    return query && studioQueryMode(query) ? query : null;
  } catch {
    return null;
  }
}
// --- end last-studio ---
