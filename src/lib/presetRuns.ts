import { isLinkSeed } from "@/lib/recording/batch";

/*
 * --- kept-run --- (round five S3.1) The run a saved preset keeps. A preset is a settings object (lib/settings.ts:
 * loadPresets, savePresets); the run is the seed that was pinned on the page when the preset was saved: a found run, a
 * link's seed, a planned clip's. The seeds live beside the presets in one more localStorage entry, a map of preset names
 * to seeds, so the presets' own entry is never touched and every preset saved before loads exactly as it did.
 * A seed is one a link carries (isLinkSeed: a whole number in the engine's signed 32-bit range, as Find hands them out).
 * Storage is a convenience of this browser: every call sits in a try/catch like the presets' own, a damaged entry reads
 * as empty, and a browser without storage keeps no run. Nothing is sent anywhere.
 */

/** The storage key of the presets' runs (the presets themselves: PRESETS_STORAGE_KEY in lib/settings.ts). */
export const PRESET_RUNS_STORAGE_KEY = "jumpingballslive_preset_runs";

/** Preset name → the seed its run plays. */
export type PresetRuns = Readonly<Record<string, number>>;

const own = (runs: PresetRuns, name: string) => Object.prototype.hasOwnProperty.call(runs, name);

/** A stored value as a map of preset names to seeds: anything that is no such map reads as empty, an entry that is no seed is left out. */
export function parsePresetRuns(raw: string | null | undefined): PresetRuns {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    // (fromEntries defines each name as the map's own entry: a preset called "__proto__" is a name like any other)
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, number] => isLinkSeed(entry[1])));
  } catch {
    return {};
  }
}

/** The run the preset `name` keeps, or null: only an entry of the map's own counts (a preset may be called "toString"). */
export function presetRunOf(runs: PresetRuns, name: string): number | null {
  const seed = own(runs, name) ? runs[name] : null;
  return isLinkSeed(seed) ? seed : null;
}

/**
 * `runs` with the run of `name` set to `seed`, or without one for null and for a number that is no seed: a preset saved
 * while no run is pinned drops the run an older preset of the same name kept, so an old seed never sticks to a new preset.
 */
export function withPresetRun(runs: PresetRuns, name: string, seed: number | null): PresetRuns {
  const rest = Object.entries(runs).filter(([key]) => key !== name);
  return Object.fromEntries(isLinkSeed(seed) ? [...rest, [name, seed + 0]] : rest); // (+ 0: "-0" is the seed 0)
}

/** The stored runs ({} on the server, without storage and for a damaged entry). */
export function loadPresetRuns(): PresetRuns {
  try {
    return typeof window === "undefined" ? {} : parsePresetRuns(window.localStorage.getItem(PRESET_RUNS_STORAGE_KEY));
  } catch {
    return {};
  }
}

function storePresetRuns(runs: PresetRuns): PresetRuns {
  try {
    window.localStorage.setItem(PRESET_RUNS_STORAGE_KEY, JSON.stringify(runs));
  } catch {
    /* quota exceeded or storage disabled: the runs stay in memory, like the presets */
  }
  return runs;
}

/** Keeps `seed` as the run of the preset `name` (null: the preset has none, and an older one of that name goes). Returns the runs as they now are. */
export function savePresetRun(name: string, seed: number | null): PresetRuns {
  return storePresetRuns(withPresetRun(loadPresetRuns(), name, seed));
}

/** Forgets the run of a deleted preset. Returns the runs as they now are. */
export function dropPresetRun(name: string): PresetRuns {
  return storePresetRuns(withPresetRun(loadPresetRuns(), name, null));
}
