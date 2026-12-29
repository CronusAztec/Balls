import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as lastStudio from "@/lib/lastStudio";
import * as studioMemory from "@/lib/studioMemory";
import { BLUEPRINT_LINK_KEYS } from "@/lib/blueprint"; // --- lab-stage-name --- (round four follow-ups: the constants' pin)
import { BLUEPRINT_PRESET_IDS, DEFAULT_BLUEPRINT_SETTINGS } from "@/lib/physics/modes/blueprint";
import { defaultSettings, settingsFromSearchParams } from "@/lib/settings";
import { labGameOf } from "@/lib/labGame";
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

  it("keeps the row empty until mount and shows the way back only for a mode the page names", () => {
    expect(src).toMatch(/^"use client";/);
    expect(src).toMatch(/useEffect\(\(\) => setQuery\(readLastStudio\(\)\), \[\]\);/);
    expect(src).toMatch(/if \(!query \|\| !mode \|\| !modes\.has\(`\$\{mode\}\.name`\)\) return <>\{children\}<\/>;/);
    const hero = read("src/components/site/Hero.tsx");
    // (round four follow-ups: the tag also hands over Mode Lab's games' names, `games`)
    // --- plate-redesign --- (no eyebrow stands over the title any more: the page's HTML holds an empty row of the link's 18 px)
    expect(hero).toMatch(/<ContinueLastVisit games=\{games\}>\s*<div className="absolute inset-x-0 bottom-full mb-2\.5 h-\[18px\] sm:mb-3\.5 lg:mb-5\.5" \/>\s*<\/ContinueLastVisit>/);
  });

  it("is a plain link: it warms the studio and dims at the tap, but does not play on arrival (D16 is the owner's)", () => {
    expect(src).toContain("useWarmUp(\"/simulator\")");
    expect(src).toContain("onClick={pendingClick}");
    expect(src).toContain("href={`/simulator${query}`}");
    expect(src).not.toMatch(/playOnArrival/);
  });

  it("keeps the eyebrow's one line: one phrase under one underline, no picture, cut at its end, the whole text in its title and name", () => {
    expect(src).not.toMatch(/<img\s/); // (no element: the comment names one)
    // --- plate-redesign --- (the 16 px picture is gone and the words are one span: two underlines stood apart by a hole)
    expect(src).not.toMatch(/backgroundImage/);
    expect(src.match(/<span[\s>]/g)).toHaveLength(1);
    expect(src).toMatch(/<span className="text-link block truncate">\{label\}<\/span>/);
    expect(src).toMatch(/title=\{label\}\s*aria-label=\{label\}/);
    // --- plate-redesign --- (the row is no eyebrow any more: one 18 px line over the title, hung there so it takes no room)
    expect(src).toMatch(/<div className="absolute inset-x-0 bottom-full mb-2\.5 flex h-\[18px\] min-w-0 text-md leading-\[18px\] sm:mb-3\.5 lg:mb-5\.5">/);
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

/*
 * --- lab-stage-name --- (round four follow-ups) Continue names a remembered Mode Lab game by its own name, on the landing page
 * and in the studio: both said "Mode Lab" while the studio's strip, once the visit was open, said "Bar Jump" (lib/lastStudio.ts
 * studioQueryGame). A Blueprint of a link keeps "Mode Lab".
 */
describe("lab-stage-name: the Mode Lab game of a remembered visit", () => {
  const games = new Set<string>(BLUEPRINT_PRESET_IDS);
  const has = (id: string) => games.has(id);
  const game = (query: string, known: (id: string) => boolean = has) => lastStudio.studioQueryGame(query, known);

  it("is the link's game, and the default game for a link that names none or one the catalog does not hold", () => {
    expect(game("?mode=blueprint&blp=barJump")).toBe("barJump");
    expect(game("?mode=blueprint&blp=barJump&seed=7&dur=20")).toBe("barJump");
    expect(game("mode=blueprint&blp=sleepers")).toBe("sleepers");
    expect(game("?mode=blueprint")).toBe("hatchery");
    expect(game("?mode=blueprint&seed=3")).toBe("hatchery");
    expect(game("?mode=blueprint&blp=")).toBe("hatchery");
    expect(game("?mode=blueprint&blp=notAGame")).toBe("hatchery");
    expect(game("?mode=blueprint&blp=bar.Jump")).toBe("hatchery");
    expect(game("?mode=blueprint&blp=BarJump")).toBe("hatchery");
  });

  it("never takes a name every object answers to, even when the page's lookup would find it", () => {
    const anything = () => true; // (a messages lookup finds inherited names: S3 review)
    for (const bad of ["toString", "constructor", "hasOwnProperty", "valueOf", "__proto__"]) {
      expect(game(`?mode=blueprint&blp=${bad}`, anything), bad).toBe("hatchery");
      expect(game(`?mode=blueprint&blp=${bad}`), bad).toBe("hatchery");
    }
    expect(game("?mode=blueprint&blp=barJump", anything)).toBe("barJump");
  });

  it("is none for a Blueprint of a link, for another mode and for a damaged query", () => {
    expect(game("?mode=blueprint&bls=b1.abc")).toBeNull();
    expect(game("?mode=blueprint&blp=barJump&bls=b1.abc")).toBeNull();
    expect(game("?mode=race&blp=barJump")).toBeNull();
    expect(game("?mode=classic")).toBeNull();
    expect(game("?blp=barJump")).toBeNull();
    expect(game("?mode=Blueprint&blp=barJump")).toBeNull();
    expect(game("")).toBeNull();
    expect(game('{"mode":"blueprint"')).toBeNull();
    // a blank `bls` is no Blueprint of a link: the settings read it so, and the strip names the game
    expect(game("?mode=blueprint&blp=barJump&bls=")).toBe("barJump");
    expect(game("?mode=blueprint&blp=barJump&bls=%20")).toBe("barJump");
  });

  it("agrees with the game the studio's strip names once the visit is open (lib/labGame.ts labGameOf of the link's settings)", () => {
    for (const query of ["mode=blueprint", "mode=blueprint&blp=barJump", "mode=blueprint&blp=lastIn&seed=4", "mode=blueprint&blp=notAGame", "mode=blueprint&blp=toString", "mode=blueprint&blp=barJump&bls=%20", "mode=blueprint&blp=barJump&bls=b1.abc", "mode=classic&blp=barJump", "mode=race"]) {
      const settings = settingsFromSearchParams(new URLSearchParams(query));
      expect(game(`?${query}`), query).toBe(labGameOf(settings));
    }
    for (const id of BLUEPRINT_PRESET_IDS) expect(game(`?mode=blueprint&blp=${id}`), id).toBe(id);
  });

  it("keeps its own words for Mode Lab equal to the Blueprint language's and the settings' (no import of either)", () => {
    expect(lastStudio.LAB_QUERY.preset).toBe(BLUEPRINT_LINK_KEYS.preset);
    expect(lastStudio.LAB_QUERY.spec).toBe(BLUEPRINT_LINK_KEYS.spec);
    expect(lastStudio.LAB_QUERY.defaultGame).toBe(DEFAULT_BLUEPRINT_SETTINGS.preset);
    expect(lastStudio.LAB_QUERY.defaultGame).toBe(defaultSettings("blueprint").blPreset);
    expect(defaultSettings(lastStudio.LAB_QUERY.mode).mode).toBe("blueprint");
    expect(games.has(lastStudio.LAB_QUERY.defaultGame)).toBe(true);
  });

  it("names every game in en, pl and es, and the landing page reads the names on the server, by id", () => {
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const names = catalog.Blueprints as Record<string, { name?: string }>;
      for (const id of BLUEPRINT_PRESET_IDS) expect(names[id]?.name, `${locale} ${id}`).toBeTruthy();
    }
    const page = read("src/app/[locale]/page.tsx");
    expect(page).toContain("const labNames = Object.fromEntries(labGames.map((game) => [game.id, game.name]));");
    expect(page).toContain("<Hero games={labNames} />");
    const hero = read("src/components/site/Hero.tsx");
    expect(hero).toContain("export default function Hero({ games = {} }: { games?: Readonly<Record<string, string>> }) {");
    const src = read("src/components/site/ContinueLastVisit.tsx");
    expect(src).toContain("const named = (id: string) => Object.prototype.hasOwnProperty.call(games, id) && !!games[id];");
    expect(src).toContain("const game = studioQueryGame(query, named);");
    expect(src).toContain("const name = game !== null && named(game) ? games[game] : modes(`${mode}.name`);");
    // still no catalog, settings or engine in the landing page's client module
    const imports = [...src.matchAll(/^import[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports).toEqual(["react", "next-intl", "@/i18n/navigation", "@/lib/lastStudio", "@/lib/linkPending"]);
  });
});
// --- end lab-stage-name ---
