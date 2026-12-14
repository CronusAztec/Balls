/*
 * --- run-link --- The seed a link to the studio carries. While a run is pinned (a found run, a seed from a link, the clip
 * planner's), the address bar and the copied share link name its seed, so a reload, a bookmark, the language switch or a
 * friend opens the same run. Pure: Simulator.tsx reads the engine's pinned seed and writes the address with these.
 * --- whole-run-export --- (round four S2.3) and the length of a run's file: Export this run on the run-end card renders the
 * run that just ended, so its file lasts the whole run even when the run outlasts the Clip Length (a 36.4 s run gave a file
 * of 30.0 s). The fast export still ends the file at the run's own finish plus the recorder's 0.5 s (ExportEndTracker).
 * --- share-midrun --- (round four S4.1, owner decision D7) and the seed the bar's Share copies: the run on the stage's, pinned
 * or not, so a link copied mid-run replays the run being watched (Classic at 3.1 s copied a link with no seed at all).
 */

/** The address parameter of a run's seed (the page reads it once, on load: parseSeed in lib/recording/batch.ts). */
export const SEED_PARAM = "seed";

/**
 * The seed the page's links carry right now: the pinned seed, or none. A split-screen race keeps its arenas' seeds in its
 * settings, and a daily challenge's link is its date, so neither adds one.
 */
export function linkSeedOf(o: { pinned: number | null; arenaCount: number; daily: boolean }): number | null {
  if (o.pinned === null || !Number.isFinite(o.pinned) || o.arenaCount > 1 || o.daily) return null;
  return Math.trunc(o.pinned);
}

/** A query (with or without its "?") with the seed set to `seed`, or without one for null: every other parameter kept in its place. No "?" in front. */
export function withLinkSeed(search: string, seed: number | null): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (seed === null) params.delete(SEED_PARAM);
  else params.set(SEED_PARAM, String(Math.trunc(seed)));
  return params.toString();
}

/** A link (absolute, or a path with a query) with its seed set to `seed`, or taken out for null; its hash kept. */
export function linkWithSeed(link: string, seed: number | null): string {
  const hashAt = link.indexOf("#");
  const hash = hashAt >= 0 ? link.slice(hashAt) : "";
  const bare = hashAt >= 0 ? link.slice(0, hashAt) : link;
  const queryAt = bare.indexOf("?");
  const base = queryAt >= 0 ? bare.slice(0, queryAt) : bare;
  const query = withLinkSeed(queryAt >= 0 ? bare.slice(queryAt + 1) : "", seed);
  return `${base}${query ? `?${query}` : ""}${hash}`;
}

// --- whole-run-export --- (round four S2.3)
/**
 * The seconds a fast export of a finished run renders: the Clip Length, or the run's length rounded up plus a second when the
 * run lasted longer, so the run's finish and the end hold after it land inside the file (the export stops 0.5 s after the
 * finish by itself). A length that is not a finite number leaves the Clip Length.
 */
export function exportSecondsOf(clipSec: number, runEndSec: number): number {
  if (!Number.isFinite(runEndSec) || runEndSec < 0) return clipSec;
  return Math.max(clipSec, Math.ceil(runEndSec) + 1);
}
// --- end whole-run-export ---

// --- share-midrun --- (round four S4.1, D7)
/**
 * The seed the transport's Share puts in its link: the seed of the run on the stage once a run has started (pinned or not,
 * as Copy link to this run on the run-end card), so the link replays the very run being watched. Undefined before a run, in
 * a split-screen race (its arenas keep their seeds in the settings) and under a daily challenge (its link is its date): the
 * page then copies the link's own seed (linkSeedOf), as before.
 */
export function shareSeedOf(o: { started: boolean; arenaCount: number; daily: boolean; seed: number | null }): number | undefined {
  if (!o.started || o.arenaCount > 1 || o.daily || o.seed === null || !Number.isFinite(o.seed)) return undefined;
  return Math.trunc(o.seed);
}
// --- end share-midrun ---
