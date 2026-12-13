import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as lastStudio from "@/lib/lastStudio";
import * as studioMemory from "@/lib/studioMemory";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- last-studio --- (round four S3.2) The landing page's Continue reads the studio's last address from lib/lastStudio.ts, the
 * storage half of lib/studioMemory.ts, which re-exports it: the studio's callers and the landing page share one key and one
 * reader, and the landing page reaches no settings. Storage is a convenience: anything missing, blocked or damaged reads null.
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const withStore = (store: Map<string, string>) =>
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("last-studio: the studio's last address, for the landing page", () => {
  it("is the very key, cap and readers studioMemory.ts re-exports", () => {
    expect(studioMemory.LAST_STUDIO_KEY).toBe(lastStudio.LAST_STUDIO_KEY);
    expect(lastStudio.LAST_STUDIO_KEY).toBe("jumpingballslive_last_studio");
    expect(studioMemory.LAST_STUDIO_MAX).toBe(lastStudio.LAST_STUDIO_MAX);
    expect(studioMemory.studioQueryOf).toBe(lastStudio.studioQueryOf);
    expect(studioMemory.studioQueryMode).toBe(lastStudio.studioQueryMode);
  });

  it("reads what the studio remembers, as the studio offers it", () => {
    const store = new Map<string, string>();
    withStore(store);
    expect(lastStudio.readLastStudio()).toBeNull();
    studioMemory.rememberStudioQuery("?mode=race&seed=5&utm_source=tiktok");
    expect(lastStudio.readLastStudio()).toBe("?mode=race&seed=5");
    expect(lastStudio.readLastStudio()).toBe(studioMemory.readStudioQuery());
    expect(lastStudio.studioQueryMode(lastStudio.readLastStudio() ?? "")).toBe("race");
    // the bare studio's address is never written, so it never replaces the last visit
    studioMemory.rememberStudioQuery("?mode=classic");
    expect(lastStudio.readLastStudio()).toBe("?mode=race&seed=5");
    expect([...store.keys()]).toEqual([lastStudio.LAST_STUDIO_KEY]);
  });

  it("gives null for damaged JSON, a bare query with no mode, an over-long one, a missing or blocked store", () => {
    const store = new Map<string, string>();
    withStore(store);
    for (const damaged of ['{"mode":"race"', "not a query", "", "?", "?seed=5", "?mode=", `?mode=race&x=${"a".repeat(lastStudio.LAST_STUDIO_MAX)}`]) {
      store.set(lastStudio.LAST_STUDIO_KEY, damaged);
      expect(lastStudio.readLastStudio(), damaged.slice(0, 40)).toBeNull();
    }
    store.delete(lastStudio.LAST_STUDIO_KEY);
    expect(lastStudio.readLastStudio()).toBeNull();
    vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("blocked"); } } });
    expect(lastStudio.readLastStudio()).toBeNull();
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("denied");
      },
    });
    expect(lastStudio.readLastStudio()).toBeNull();
    vi.unstubAllGlobals();
    expect(lastStudio.readLastStudio()).toBeNull(); // (Node has no window)
  });

  // --- last-studio --- (S3 review) the messages' lookup finds inherited names: "toString" read as a mode, "constructor" as "Object"
  it("gives null for a stored mode that is no mode's id: a name every object answers to, or a dotted path", () => {
    const store = new Map<string, string>();
    withStore(store);
    for (const bad of ["?mode=toString", "?mode=constructor&seed=1", "?mode=hasOwnProperty", "?mode=valueOf", "?mode=__proto__", "?mode=classic.constructor", "?mode=Classic", "?mode=race%20"]) {
      store.set(lastStudio.LAST_STUDIO_KEY, bad);
      expect(lastStudio.readLastStudio(), bad).toBeNull();
      expect(lastStudio.studioQueryMode(bad), bad).toBeNull();
    }
    for (const good of ["?mode=race&seed=5", "?mode=polyrhythm", "?mode=blueprint&blp=thinIce", "?mode=fightLeague&r=2"]) {
      store.set(lastStudio.LAST_STUDIO_KEY, good);
      expect(lastStudio.readLastStudio(), good).toBe(good);
    }
  });

  it("imports nothing but the campaign names: no settings, no engine, no mode", () => {
    const imports = [...read("src/lib/lastStudio.ts").matchAll(/^import[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports).toEqual(["@/lib/analytics/attribution"]);
    expect(read("src/lib/studioMemory.ts")).toMatch(/export \{ LAST_STUDIO_KEY, LAST_STUDIO_MAX, studioQueryMode, studioQueryOf \} from "@\/lib\/lastStudio";/);
  });
});

describe("last-studio: Continue on the landing page", () => {
  const src = read("src/components/site/ContinueLastVisit.tsx");

  it("shows the eyebrow until mount and the way back only for a mode the page names", () => {
    expect(src).toMatch(/^"use client";/);
    expect(src).toMatch(/useEffect\(\(\) => setQuery\(readLastStudio\(\)\), \[\]\);/);
    expect(src).toMatch(/if \(!query \|\| !mode \|\| !modes\.has\(`\$\{mode\}\.name`\)\) return <>\{children\}<\/>;/);
    const hero = read("src/components/site/Hero.tsx");
    expect(hero).toMatch(/<ContinueLastVisit>\s*<div className="eyebrow text-ink-3">\{t\("hero\.eyebrow"\)\}<\/div>\s*<\/ContinueLastVisit>/);
  });

  it("is a plain link: it warms the studio and dims at the tap, but does not play on arrival (D16 is the owner's)", () => {
    expect(src).toContain("useWarmUp(\"/simulator\")");
    expect(src).toContain("onClick={pendingClick}");
    expect(src).toContain("href={`/simulator${query}`}");
    expect(src).not.toMatch(/playOnArrival/);
  });

  it("keeps the eyebrow's one line: a background picture (no <img>), the name cut, the whole text in its title and name", () => {
    expect(src).not.toMatch(/<img\s/); // (no element: the comment names one)
    expect(src).toMatch(/<span aria-hidden="true" className="h-4 w-4 [^"]*" style=\{\{ backgroundImage:/);
    expect(src).toMatch(/<span className="min-w-0 truncate">\{name\}<\/span>/);
    expect(src).toMatch(/title=\{label\}\s*aria-label=\{label\}/);
    expect(src).toMatch(/<div className="eyebrow flex min-w-0 text-ink-3">/);
    // a touch target of 44 px (18 + 2 × 13), its padding taken back by its margin, as the hero's pricing link does
    expect(src).toContain("[@media(pointer:coarse)]:-my-[13px] [@media(pointer:coarse)]:py-[13px]");
  });

  it("uses words every language has: the studio's own Continue and the modes' names", () => {
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const site = catalog.SiteRedesign as { studio: { continueLast?: string }; hero: Record<string, string> };
      expect(site.studio.continueLast, locale).toBeTruthy();
      expect(site.hero.previewPause, locale).toBeTruthy();
      expect(site.hero.previewPlay, locale).toBeTruthy();
      expect(site.hero.previewPause, locale).not.toBe(site.hero.previewPlay);
    }
  });
});
