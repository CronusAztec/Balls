import { afterEach, describe, expect, it, vi } from "vitest";
import { PRESET_RUNS_STORAGE_KEY, dropPresetRun, loadPresetRuns, parsePresetRuns, presetRunOf, savePresetRun, withPresetRun } from "@/lib/presetRuns";
import { MAX_SEED, MIN_SEED } from "@/lib/recording/batch";
import { PRESETS_STORAGE_KEY } from "@/lib/settings";

/*
 * --- kept-run --- (round five S3.1) A saved preset keeps the run it was saved on: lib/presetRuns.ts holds a map of preset
 * names to seeds in one localStorage entry beside the presets. The presets' own entry is never written here, so every
 * preset saved before loads as it did. Storage is a convenience: a missing, blocked or damaged store keeps no run.
 */

const withStore = (store: Map<string, string>) =>
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("kept-run: the run a saved preset keeps", () => {
  it("round-trips a preset's run through the browser's storage, under a key of its own", () => {
    const store = new Map<string, string>();
    withStore(store);
    expect(loadPresetRuns()).toEqual({});
    expect(savePresetRun("Morning clip", 7)).toEqual({ "Morning clip": 7 });
    expect(loadPresetRuns()).toEqual({ "Morning clip": 7 });
    expect(presetRunOf(loadPresetRuns(), "Morning clip")).toBe(7);
    expect(presetRunOf(loadPresetRuns(), "Another")).toBeNull();
    // one entry, beside the presets: the presets' own entry is not this module's to write
    expect(PRESET_RUNS_STORAGE_KEY).toBe("jumpingballslive_preset_runs");
    expect(PRESET_RUNS_STORAGE_KEY).not.toBe(PRESETS_STORAGE_KEY);
    expect([...store.keys()]).toEqual([PRESET_RUNS_STORAGE_KEY]);
    expect(JSON.parse(store.get(PRESET_RUNS_STORAGE_KEY)!)).toEqual({ "Morning clip": 7 });
  });

  it("keeps every seed Find hands out, negative ones included, and no other number", () => {
    const store = new Map<string, string>();
    withStore(store);
    for (const seed of [0, 1, -1, 1618551066, MIN_SEED, MAX_SEED]) {
      savePresetRun("p", seed);
      expect(presetRunOf(loadPresetRuns(), "p"), String(seed)).toBe(seed);
    }
    for (const bad of [1.5, NaN, Infinity, MAX_SEED + 1, MIN_SEED - 1]) {
      savePresetRun("p", 7);
      expect(savePresetRun("p", bad), String(bad)).toEqual({});
      expect(loadPresetRuns()).toEqual({});
    }
    expect(savePresetRun("p", -0)).toEqual({ p: 0 });
    expect(Object.is(loadPresetRuns().p, 0)).toBe(true);
  });

  it("a second save under the same name replaces the run", () => {
    const store = new Map<string, string>();
    withStore(store);
    savePresetRun("a", 7);
    savePresetRun("b", 11);
    expect(savePresetRun("a", 99)).toEqual({ a: 99, b: 11 });
    expect(loadPresetRuns()).toEqual({ a: 99, b: 11 });
  });

  it("a save with no run drops the name's older run, so an old seed never sticks to a new preset", () => {
    const store = new Map<string, string>();
    withStore(store);
    savePresetRun("a", 7);
    savePresetRun("b", 11);
    expect(savePresetRun("a", null)).toEqual({ b: 11 });
    expect(loadPresetRuns()).toEqual({ b: 11 });
    expect(presetRunOf(loadPresetRuns(), "a")).toBeNull();
    // and a name that never had one stays without
    expect(savePresetRun("c", null)).toEqual({ b: 11 });
  });

  it("deleting a preset drops its run and leaves the others", () => {
    const store = new Map<string, string>();
    withStore(store);
    savePresetRun("a", 7);
    savePresetRun("b", 11);
    expect(dropPresetRun("a")).toEqual({ b: 11 });
    expect(loadPresetRuns()).toEqual({ b: 11 });
    expect(dropPresetRun("never saved")).toEqual({ b: 11 });
    expect(dropPresetRun("b")).toEqual({});
    expect(loadPresetRuns()).toEqual({});
  });

  it("a broken stored value reads as empty, and an entry that is no seed is left out", () => {
    for (const broken of [null, undefined, "", "{broken", "null", "[]", "7", '"seven"', "true", "[1,2]"]) expect(parsePresetRuns(broken), String(broken)).toEqual({});
    expect(parsePresetRuns('{"a":7,"b":"7","c":1.5,"d":null,"e":{"seed":7},"f":[7],"g":true,"h":-3,"i":4294967296}')).toEqual({ a: 7, h: -3 });
    const store = new Map<string, string>([[PRESET_RUNS_STORAGE_KEY, "{broken"]]);
    withStore(store);
    expect(loadPresetRuns()).toEqual({});
    // the next save writes a whole map again
    expect(savePresetRun("a", 7)).toEqual({ a: 7 });
    expect(JSON.parse(store.get(PRESET_RUNS_STORAGE_KEY)!)).toEqual({ a: 7 });
  });

  it("a missing or blocked store keeps no run and never throws: the preset saves and loads as before", () => {
    // Node has no window
    expect(loadPresetRuns()).toEqual({});
    expect(() => savePresetRun("a", 7)).not.toThrow();
    expect(() => dropPresetRun("a")).not.toThrow();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadPresetRuns()).toEqual({});
    expect(() => savePresetRun("a", 7)).not.toThrow();
    expect(() => dropPresetRun("a")).not.toThrow();
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("denied");
      },
    });
    expect(loadPresetRuns()).toEqual({});
    expect(() => savePresetRun("a", 7)).not.toThrow();
    // a full store (the write throws): the map of this session still comes back, as the presets stay in memory
    const store = new Map<string, string>([[PRESET_RUNS_STORAGE_KEY, '{"b":11}']]);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: () => {
          throw new Error("quota");
        },
      },
    });
    expect(savePresetRun("a", 7)).toEqual({ a: 7, b: 11 });
    expect(JSON.parse(store.get(PRESET_RUNS_STORAGE_KEY)!)).toEqual({ b: 11 });
  });

  it("a preset named like something every object has keeps the run it was given, and none it was not", () => {
    const store = new Map<string, string>();
    withStore(store);
    for (const name of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
      expect(presetRunOf(loadPresetRuns(), name), name).toBeNull();
      expect(presetRunOf({}, name), name).toBeNull();
    }
    savePresetRun("__proto__", 5);
    savePresetRun("toString", 6);
    expect(presetRunOf(loadPresetRuns(), "__proto__")).toBe(5);
    expect(presetRunOf(loadPresetRuns(), "toString")).toBe(6);
    expect(presetRunOf(loadPresetRuns(), "constructor")).toBeNull();
    expect(Object.keys(loadPresetRuns()).sort()).toEqual(["__proto__", "toString"]);
    dropPresetRun("__proto__");
    expect(presetRunOf(loadPresetRuns(), "__proto__")).toBeNull();
    expect(presetRunOf(loadPresetRuns(), "toString")).toBe(6);
  });

  it("withPresetRun is pure: the map it is given is never changed", () => {
    const runs = Object.freeze({ a: 7 });
    expect(withPresetRun(runs, "b", 11)).toEqual({ a: 7, b: 11 });
    expect(withPresetRun(runs, "a", null)).toEqual({});
    expect(withPresetRun(runs, "a", 1.5)).toEqual({});
    expect(runs).toEqual({ a: 7 });
  });
});
