import { isAttributionParam } from "@/lib/analytics/attribution";

/*
 * --- last-studio --- (round four S3.2) The studio's last address, kept in this browser only, as the studio writes it
 * (studioMemory.ts rememberStudioQuery). The storage half lives here, apart from the undo history and the settings, so the
 * landing page's Continue (components/site/ContinueLastVisit.tsx) reads it without reaching the settings, the engine or a
 * mode (tests/perfGuards.test.ts keeps the site's client modules off them). studioMemory.ts re-exports the key, its cap and
 * the two readers the studio had (studioQueryOf, studioQueryMode), so the studio's callers stay as they were; the Mode Lab
 * reader added since (LAB_QUERY, studioQueryGame) is imported from here. No new stored value: the key is the studio's own,
 * and the Privacy page names it.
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
 * --- lab-stage-name --- (round four follow-ups) What a remembered query says of Mode Lab, in this module's own words (it
 * stays off the settings and the Blueprint language, as the header says): the mode's id, the link keys of a catalog game and
 * of a link's own Blueprint, and the game the mode plays when its link names none. tests/lastStudio.test.ts pins them to
 * BLUEPRINT_LINK_KEYS and DEFAULT_BLUEPRINT_SETTINGS.preset.
 */
export const LAB_QUERY = { mode: "blueprint", preset: "blp", spec: "bls", defaultGame: "hatchery" } as const;

/**
 * The Mode Lab game a remembered query opens, so Continue names it as the studio's strip does ("Bar Jump", where both said
 * "Mode Lab"); null: another mode, or a Blueprint of a link (`bls`, a stranger's game: "Mode Lab" stays). The `blp` when
 * `has` knows it as a game (an id's shape and no name every object answers to, as studioQueryMode tests a mode), else the
 * default game: the studio plays that one for a link without a `blp` and for a `blp` it does not know.
 */
export function studioQueryGame(query: string, has: (game: string) => boolean): string | null {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(query);
  } catch {
    return null;
  }
  if (params.get("mode") !== LAB_QUERY.mode || (params.get(LAB_QUERY.spec) ?? "").trim()) return null; // (a blank `bls` is no Blueprint, as the settings read it)
  const game = params.get(LAB_QUERY.preset);
  return game && /^[a-z][A-Za-z0-9]*$/.test(game) && !(game in Object.prototype) && has(game) ? game : LAB_QUERY.defaultGame;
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
