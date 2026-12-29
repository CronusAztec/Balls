import { describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { MODE_CARD_ORDER } from "@/lib/modes";
import {
  MODE_SHELF_IDS,
  MODE_SHELVES,
  MODE_SINCE,
  MODE_SINCE_BASELINE,
  MODE_SORT_IDS,
  WALL_DEFAULTS,
  WALL_QUERY_MAX,
  aspectRatioLabel,
  familyOf,
  isNewMode,
  modeFamilies,
  modeShelves,
  modesForFilter,
  modesOnShelf,
  modeNeighbours,
  paletteControlEntries,
  paletteMatches,
  shelfOf,
  sortModes,
  wallStateFromSearch,
  wallStateToSearch,
  type PaletteEntry,
  type PaletteGroup,
} from "@/lib/siteDesign";
import { CLIP_FONT_FAMILY, FALLBACK_FONT_FAMILY, FONT_FACES, FONT_FAMILY, FONT_RANGES } from "@/app/fonts";
import { FONT_LICENCES } from "@/lib/licences";
import { PWA_BACKGROUND_COLOR, PWA_THEME_COLOR } from "@/lib/pwa";
import { INK, PAPER, PLATE } from "@/lib/site";
import { LAB_GAME_NAMES_EN, MODE_SEARCH_WORDS, SEARCH_LOCALES, SHELF_SEARCH_WORDS, labGameNames, modePaletteWords, modeSearchWords, searchModes, type ModeSearchItem } from "@/lib/modeSearch"; // --- mode-search ---
import { RECENT_MODES_KEY, RECENT_MODES_MAX, parseRecentModes, readRecentModes, rememberRecentMode, withRecentMode } from "@/lib/modeRecent"; // --- mode-shelves ---
import { BLUEPRINT_CATALOG_IDS } from "@/lib/blueprint/catalog"; // --- mode-search --- (round three S2.3) Mode Lab's games
import changelog from "@/content/changelog.json";
import pkg from "../package.json";
import { paletteKeyGroups, type ControlSection } from "@/components/simulator/Controls";
import { MODE_BLOCK_KEYS, MODE_BLOCK_KEY_SET, sectionKeyShown, wallControlsOf, type PanelShown } from "@/components/simulator/panelKeys";
import { supportsObstacles } from "@/lib/physics/obstacleEditor";
import { SETTING_SEARCH_WORDS, settingMatches, settingSearchWords } from "@/components/simulator/panelKeys"; // --- panel-basics ---
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/* --- site-redesign --- the pure parts of the new layout: mode families, the stage strip's format, the palette matcher,
   the messages of the redesign and the design rules the sweep established. */

type Tree = { [key: string]: string | Tree };
const flat = (tree: Tree, prefix = ""): string[] => Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : flat(v, `${prefix}${k}.`)));

describe("mode families", () => {
  it("cover every mode exactly once, in card order, and only non-empty families", () => {
    const families = modeFamilies();
    const all = families.flatMap((f) => f.modes);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(MODE_CARD_ORDER.filter((m) => MODE_IDS.includes(m)).sort());
    for (const f of families) {
      expect(f.modes.length).toBeGreaterThan(0);
      for (const m of f.modes) expect(familyOf(m)).toBe(f.id);
      expect(f.modes).toEqual(MODE_CARD_ORDER.filter((m) => f.modes.includes(m)));
    }
  });

  it("filter to one family or show them all", () => {
    expect(modesForFilter("all")).toEqual(modeFamilies().flatMap((f) => f.modes));
    for (const f of modeFamilies()) expect(modesForFilter(f.id)).toEqual(f.modes);
  });

  it("have a translated chip label in every language", () => {
    for (const m of [en, pl, es]) for (const f of modeFamilies()) expect((m.SiteRedesign.families as Record<string, string>)[f.id]?.length ?? 0).toBeGreaterThan(0);
  });
});

/* --- mode-shelves --- the visitor's layer over the registry: where the wall, the picker and the footer put each mode */
describe("mode shelves", () => {
  const cap = (id: string) => id[0].toUpperCase() + id.slice(1);

  it("place every mode with a card exactly once, on the shelves in their order", () => {
    const shelves = modeShelves();
    expect(shelves.map((f) => f.id)).toEqual([...MODE_SHELF_IDS]);
    const all = shelves.flatMap((f) => f.modes);
    expect(new Set(all).size).toBe(all.length);
    // the wall shows exactly the modes the hero counts (the smoke suite compares the two numbers)
    expect([...all].sort()).toEqual([...modesForFilter("all")].sort());
    expect(Object.keys(MODE_SHELVES).sort()).toEqual([...MODE_IDS].sort());
    for (const f of shelves) {
      expect(f.modes.length).toBeGreaterThan(0);
      for (const m of f.modes) expect(shelfOf(m)).toBe(f.id);
      expect(modesOnShelf(f.id)).toEqual(f.modes);
      // a shelf's order is the order MODE_SHELVES writes its modes in
      expect(f.modes).toEqual((Object.keys(MODE_SHELVES) as ModeId[]).filter((m) => MODE_SHELVES[m] === f.id));
    }
    expect(modesOnShelf("all")).toEqual(all);
  });

  it("put every fight, team game and race under Battle with Fight League first, and none of them elsewhere", () => {
    const battle = modesOnShelf("battle");
    expect(battle[0]).toBe("fightLeague");
    expect(battle).toEqual(expect.arrayContaining(["fightLeague", "battle", "stringBattle", "ctf", "territory", "landClaim", "race", "maze"]));
    // (the registry's own "rhythm" family holds four of them: the catch-all the shelves replace on the wall)
    expect(["battle", "ctf", "fightLeague", "race"].map((m) => familyOf(m as ModeId))).toEqual(["rhythm", "rhythm", "rhythm", "rhythm"]);
  });

  it("keep the neighbours the smoke suite looks for under one heading", () => {
    const together: [ModeId[], string][] = [
      [["runner", "paddle", "drop", "beatDrop"], "music"],
      [["orbGrid", "pendulum", "hoops", "starChords", "illusion"], "loops"],
      [["classic", "conveyor", "colourSort", "brickRebuild"], "escape"],
      [["maze", "stringBattle", "landClaim", "territory", "fightLeague", "ctf"], "battle"],
      [["mergeRing", "spiralGlass", "glass"], "smash"],
      [["journey"], "journey"],
      [["blueprint"], "lab"],
    ];
    for (const [modes, shelf] of together) for (const m of modes) expect(shelfOf(m), m).toBe(shelf);
    // Journey and Lab are one card each, so they share the wall's last row (the smoke suite needs a shared row)
    expect(modeShelves().slice(-2).map((f) => [f.id, f.modes.length])).toEqual([["journey", 1], ["lab", 1]]);
  });

  it("have a chip label and a heading in every language, and only the Music heading says rhythm", () => {
    for (const [locale, m] of [["en", en], ["pl", pl], ["es", es]] as const) {
      for (const id of MODE_SHELF_IDS) {
        expect((m.SiteRedesign.families as Record<string, string>)[id]?.length ?? 0, `${locale} families.${id}`).toBeGreaterThan(0);
        expect((m.Headings as Record<string, string>)[`modes${cap(id)}`]?.length ?? 0, `${locale} Headings.modes${cap(id)}`).toBeGreaterThan(0);
      }
    }
    // scripts/smoke-test.mjs finds the Beat Runner's shelf as the first heading that says "music", and looks these up by name
    const headings = en.Headings as Record<string, string>;
    expect(MODE_SHELF_IDS.filter((id) => /music/i.test(headings[`modes${cap(id)}`]))).toEqual(["music"]);
    expect([headings.modesEscape, headings.modesBattle, headings.modesJourney]).toEqual(["Escape", "Battle", "Journey"]);
    expect([headings.modesMusic, headings.modesLoops, headings.modesSmash]).toEqual(["Music", "Loops", "Smash"]);
    // a family has one name: the wall's heading says what its chip says
    for (const [locale, m] of Object.entries({ en, pl, es })) {
      for (const id of MODE_SHELF_IDS) expect((m.Headings as Record<string, string>)[`modes${cap(id)}`], `${locale} ${id}`).toBe((m.SiteRedesign.families as Record<string, string>)[id]);
    }
  });

  // --- studio-fit --- the stage strip's arrows
  it("give every mode on the wall a previous and a next mode in the wall's order, round from the last to the first", () => {
    const all = modesOnShelf("all");
    all.forEach((mode, i) => expect(modeNeighbours(mode), mode).toEqual({ prev: all[(i - 1 + all.length) % all.length], next: all[(i + 1) % all.length] }));
    expect(modeNeighbours(all[0])?.prev).toBe("blueprint"); // Mode Lab ends the wall
    expect(modeNeighbours("blueprint")?.next).toBe(all[0]);
    // stepping on from any mode visits every mode once and comes back
    const seen: ModeId[] = [];
    for (let at: ModeId = all[0]; seen.length <= all.length && !seen.includes(at); at = modeNeighbours(at)!.next) seen.push(at);
    expect(seen).toEqual(all);
    expect(modeNeighbours("classic", ["classic"])).toBeNull();
    expect(modeNeighbours("classic", ["portal", "grow"])).toBeNull();
  });
});

/* --- mode-shelves --- the Newest sort and the "New" badge */
describe("when each mode arrived", () => {
  const parts = (v: string) => v.split(".").map(Number);
  const newer = (a: string, b: string) => parts(a)[0] - parts(b)[0] || parts(a)[1] - parts(b)[1] || parts(a)[2] - parts(b)[2];
  const site = (changelog.releases as { product: string; version: string; headline: { en: string }; items: { text: { en: string } }[] }[]).filter((r) => r.product === "site");

  it("is the website version whose release notes first name the mode, 1.0.0 for the ten ring modes", () => {
    expect(site.length).toBeGreaterThan(10);
    const oldestFirst = [...site].sort((a, b) => newer(a.version, b.version));
    const baseline = MODE_IDS.filter((m) => MODE_SINCE[m] === MODE_SINCE_BASELINE);
    expect([...baseline].sort()).toEqual(["accumulation", "classic", "colorMatch", "grow", "lines", "multiply", "paint", "portal", "shatter", "target"]);
    for (const mode of MODE_IDS) {
      expect(MODE_SINCE[mode], mode).toMatch(/^\d+\.\d+\.\d+$/);
      if (baseline.includes(mode)) continue;
      const name = (en.Modes as Record<string, { name?: string }>)[mode]?.name ?? "";
      expect(name, mode).not.toBe("");
      const first = oldestFirst.find((r) => [r.headline.en, ...r.items.map((i) => i.text.en)].some((text) => text.includes(name)));
      // a mode no release names yet is one still being built: it carries the version it will ship in, not an old one
      if (first) expect(MODE_SINCE[mode], `${mode} (${name}) is first named in ${first.version}`).toBe(first.version);
      else expect(newer(MODE_SINCE[mode], pkg.version), `${mode} (${name}) is in no release note yet`).toBeGreaterThanOrEqual(0);
    }
  });

  it("marks a mode new for two minor versions, and one that is ahead of the site", () => {
    expect(MODE_SINCE.blueprint).toBe("1.15.0");
    expect(["1.14.0", "1.15.0", "1.15.3", "1.16.0", "1.17.0", "1.18.0"].map((v) => isNewMode("blueprint", v))).toEqual([true, true, true, true, false, false]);
    expect(isNewMode("classic", "1.1.0")).toBe(true);
    expect(isNewMode("classic", "1.2.0")).toBe(false);
    expect(isNewMode("blueprint", "1.17.0", 3)).toBe(true);
    // another major version, or a version that is not one (vitest's and a broken build's "0.0.0-dev"), marks nothing
    for (const mode of MODE_IDS) expect(isNewMode(mode, "2.0.0") || isNewMode(mode, "0.0.0-dev") || isNewMode(mode, ""), mode).toBe(false);
  });

  // --- gallery-every-mode --- (Lane E, E2) the two modes of the coming release wear the badge on today's site, after their release
  // and one minor version later, and lose it two minor versions after it
  it("marks Song Ring and Sand Plate new before their release, with it and one version after", () => {
    for (const mode of ["songRing", "sandPlate"] as const) {
      expect(MODE_SINCE[mode], mode).toBe("1.18.0");
      expect(["1.17.0", "1.18.0", "1.18.2", "1.19.0", "1.20.0"].map((v) => isNewMode(mode, v)), mode).toEqual([true, true, true, true, false]);
    }
  });

  it("sorts by arrival, newest first, and by name in the page's language", () => {
    expect([...MODE_SORT_IDS]).toEqual(["featured", "newest", "az"]);
    const some: ModeId[] = ["classic", "drop", "mergeRing", "multiply", "blueprint", "fightLeague"];
    const name = (m: ModeId) => (en.Modes as unknown as Record<string, { name: string }>)[m].name;
    expect(sortModes(some, "featured", name, "en")).toEqual(some);
    expect(sortModes(some, "featured", name, "en")).not.toBe(some);
    // modes of one version keep the order they came in (classic before multiply)
    expect(sortModes(some, "newest", name, "en")).toEqual(["blueprint", "mergeRing", "fightLeague", "drop", "classic", "multiply"]);
    expect(sortModes(some, "az", name, "en")).toEqual(["drop", "classic", "fightLeague", "mergeRing", "blueprint", "multiply"]); // Ball Drop, Classic, Fight League, Merge Ring, Mode Lab, Multiply
    const polish: Partial<Record<ModeId, string>> = { classic: "Żaba", drop: "ananas", box: "Łoś", glass: "Zebra", grow: "Lot" };
    expect(sortModes(["classic", "drop", "box", "glass", "grow"], "az", (m) => polish[m] ?? "", "pl")).toEqual(["drop", "grow", "box", "glass", "classic"]);
    const all = modesOnShelf("all");
    const newest = sortModes(all, "newest", name, "en");
    expect([...newest].sort()).toEqual([...all].sort());
    for (let i = 1; i < newest.length; i++) expect(newer(MODE_SINCE[newest[i - 1]], MODE_SINCE[newest[i]]), `${newest[i - 1]} before ${newest[i]}`).toBeGreaterThanOrEqual(0);
  });
});

/* --- mode-shelves --- ?family=battle&q=merge&sort=az on the landing page */
describe("the wall's state in the address", () => {
  it("reads the shelf, the search and the sort, and falls back to the default for anything else", () => {
    expect(wallStateFromSearch("")).toEqual(WALL_DEFAULTS);
    expect(WALL_DEFAULTS).toEqual({ shelf: "all", query: "", sort: "featured" });
    expect(wallStateFromSearch("?family=battle&q=merge%20ring&sort=az")).toEqual({ shelf: "battle", query: "merge ring", sort: "az" });
    expect(wallStateFromSearch("?family=rhythm&sort=oldest&utm_source=x")).toEqual(WALL_DEFAULTS); // (the registry's family is no shelf)
    expect(wallStateFromSearch("?family=__proto__&sort=constructor")).toEqual(WALL_DEFAULTS);
    expect(wallStateFromSearch(`?q=${"a".repeat(200)}`).query).toHaveLength(WALL_QUERY_MAX);
  });

  it("writes only what differs from the default and keeps every other parameter", () => {
    expect(wallStateToSearch(WALL_DEFAULTS)).toBe("");
    expect(wallStateToSearch({ shelf: "battle", query: "", sort: "featured" })).toBe("?family=battle");
    expect(wallStateToSearch({ shelf: "battle", query: "  merge ring ", sort: "az" }, "?utm_source=clip&family=escape")).toBe("?utm_source=clip&family=battle&q=merge+ring&sort=az");
    expect(wallStateToSearch(WALL_DEFAULTS, "?family=battle&q=a&sort=newest&utm_source=clip")).toBe("?utm_source=clip");
    expect(wallStateToSearch(WALL_DEFAULTS, "?family=battle&q=a")).toBe("");
  });

  it("round-trips every shelf with every sort", () => {
    for (const shelf of ["all", ...MODE_SHELF_IDS] as const) {
      for (const sort of MODE_SORT_IDS) {
        const state = { shelf, query: "żółw & co", sort };
        expect(wallStateFromSearch(wallStateToSearch(state, "?gclid=1"))).toEqual(state);
      }
    }
  });
});

/* --- mode-search --- the search field of the wall and the picker */
describe("mode search", () => {
  const CATALOGS = { en, pl, es } as const;
  const itemsOf = (locale: keyof typeof CATALOGS): ModeSearchItem[] =>
    modesOnShelf("all").map((id) => {
      const mode = (CATALOGS[locale].Modes as unknown as Record<string, { name: string; description: string }>)[id];
      return { id, name: mode.name, description: mode.description, shelf: (CATALOGS[locale].SiteRedesign.families as Record<string, string>)[shelfOf(id)] };
    });
  const find = (locale: keyof typeof CATALOGS, query: string) => searchModes(itemsOf(locale), query, locale);

  it("finds every mode first by its own name, in every language", () => {
    for (const locale of SEARCH_LOCALES) for (const item of itemsOf(locale)) expect(find(locale, item.name)[0], `${locale} "${item.name}"`).toBe(item.id);
  });

  it("finds what a visitor wants to see: a fight, a race, a merge, a loop, music, a countdown", () => {
    expect(find("en", "fight")).toEqual(modesOnShelf("battle"));
    expect(find("en", "race")).toEqual(["race", "maze"]);
    expect(find("en", "merge")[0]).toBe("mergeRing");
    expect([...find("en", "merge")].sort()).toEqual([...modesOnShelf("smash")].sort());
    expect(find("en", "loop")).toEqual(modesOnShelf("loops"));
    expect(find("en", "music")).toEqual(modesOnShelf("music"));
    expect(find("en", "countdown")).toEqual(["target", "box"]);
    expect(find("en", "duel")).toEqual(["fightLeague", "stringBattle"]);
    expect(find("en", "dvd")).toEqual(["box"]);
    expect(find("en", "ctf")).toEqual(["ctf"]);
  });

  it("ranks the name above the search words, the words above the shelf, the shelf above the one-liner", () => {
    // "Metronomes & Polyrhythms" holds the word, the Music shelf answers to it
    expect(find("en", "rhythm")).toEqual(["polyrhythm", ...modesOnShelf("music")]);
    // two names, a search word (Shatter), then the rest of the Smash shelf
    expect(find("en", "smash").slice(0, 3)).toEqual(["brickRebuild", "glass", "shatter"]);
    // a name that starts with the search comes before one that only holds the word
    expect(find("en", "glass").slice(0, 2)).toEqual(["glass", "spiralGlass"]);
    expect(find("en", "pendulum").slice(0, 2)).toEqual(["pendulum", "doublePendulum"]);
    // every word of the search has to match
    expect(find("en", "beat run")).toEqual(["runner"]);
    expect(find("en", "fight zzz")).toEqual([]);
  });

  it("answers in Polish and Spanish, without diacritics, and to the English name on every page", () => {
    expect(find("pl", "walka")).toEqual(modesOnShelf("battle"));
    expect(find("pl", "petla")).toEqual(modesOnShelf("loops"));
    expect(find("pl", "pętla")).toEqual(modesOnShelf("loops"));
    expect(find("pl", "wyscig")).toEqual(["race", "maze"]);
    expect(find("pl", "laczenie")[0]).toBe("mergeRing");
    expect(find("es", "pelea")).toEqual(modesOnShelf("battle"));
    expect(find("es", "fusion")[0]).toBe("mergeRing");
    expect(find("es", "musica")).toEqual(modesOnShelf("music"));
    for (const locale of ["pl", "es"] as const) {
      expect(find(locale, "fight league"), locale).toEqual(["fightLeague"]);
      expect(find(locale, "merge ring"), locale).toEqual(["mergeRing"]);
      expect(find(locale, "spiral glass"), locale).toEqual(["spiralGlass"]);
    }
  });

  // --- review fix (mode-shelves) --- a visitor types the plural or the form their language bends the word into
  it("finds a plural or an inflected word: fights, races, battles, walki, peleas", () => {
    expect(find("en", "fights")).toEqual(find("en", "fight"));
    expect(find("en", "fighting")).toEqual(find("en", "fight"));
    expect(find("en", "races")).toEqual(["race", "maze"]);
    expect(find("en", "battles")).toEqual(find("en", "battle"));
    expect(find("en", "battle")).toEqual(["battle", "stringBattle", ...modesOnShelf("battle").filter((m) => m !== "battle" && m !== "stringBattle")]);
    expect(find("en", "duels")).toEqual(["fightLeague", "stringBattle"]);
    expect(find("en", "songs")).toEqual(modesOnShelf("music"));
    expect(find("en", "loops")).toEqual(modesOnShelf("loops"));
    expect(find("en", "merging")[0]).toBe("mergeRing");
    expect([...find("en", "merging")].sort()).toEqual([...modesOnShelf("smash")].sort());
    expect(find("pl", "walki")).toEqual(modesOnShelf("battle"));
    expect(find("pl", "bitwy")).toEqual(find("pl", "bitwa"));
    expect(find("pl", "bitwa").length).toBe(modesOnShelf("battle").length);
    expect(find("pl", "pojedynki")).toEqual(["fightLeague", "stringBattle"]);
    expect(find("pl", "muzyczne")).toEqual(modesOnShelf("music"));
    expect(find("pl", "drużyna")).toEqual(expect.arrayContaining(["ctf", "territory", "landClaim"]));
    expect(find("es", "peleas")).toEqual(modesOnShelf("battle"));
    expect(find("es", "luchas")).toEqual(modesOnShelf("battle"));
    expect(find("es", "batallas")).toEqual(find("es", "batalla"));
    expect(find("es", "batalla").length).toBe(modesOnShelf("battle").length);
    expect(find("es", "duelos")).toEqual(["fightLeague", "stringBattle"]);
    expect(find("es", "canciones")).toEqual(modesOnShelf("music"));
    // (a form of a word never lists a mode twice)
    for (const q of ["fight", "walka", "pelea", "loop", "music"]) for (const locale of SEARCH_LOCALES) expect(new Set(find(locale, q)).size, `${locale} ${q}`).toBe(find(locale, q).length);
    // four letters in common are the least: three find nothing more than the word did
    expect(find("en", "racks")).toEqual([]);
    expect(find("en", "fig")).toEqual(find("en", "fight"));
  });

  it("finds every mode first by its English name on the Polish and the Spanish page", () => {
    for (const locale of ["pl", "es"] as const) for (const item of itemsOf("en")) expect(find(locale, item.name)[0], `${locale} "${item.name}"`).toBe(item.id);
  });

  it("passes over a word that says nothing, and its start while it is typed, but finds no mode by such words alone", () => {
    for (const locale of ["pl", "es"] as const) {
      for (const typed of ["capture t", "capture th", "capture the", "capture the f", "capture the flag"]) expect(find(locale, typed), `${locale} "${typed}"`).toEqual(["ctf"]);
      expect(find(locale, "the"), locale).toEqual([]);
      expect(find(locale, "of the"), locale).toEqual([]);
    }
    expect(find("en", "capture the flag")).toEqual(["ctf"]);
    expect(find("en", "fight zzz the")).toEqual([]);
  });

  it("gives every mode for an empty search, nothing for nonsense, and never the same mode twice", () => {
    const all = modesOnShelf("all");
    expect(find("en", "")).toEqual(all);
    expect(find("en", "   ")).toEqual(all);
    expect(find("en", "zzzz")).toEqual([]);
    expect(find("en", "?!")).toEqual(all); // (no letter or digit: nothing to look for)
    for (const q of ["a", "b", "ball", "s"]) expect(new Set(find("en", q)).size, q).toBe(find("en", q).length);
    // an unknown language searches with the English words
    expect(searchModes(itemsOf("en"), "duel", "de")).toEqual(["fightLeague", "stringBattle"]);
  });

  it("has search words for every mode and every shelf in English, Polish and Spanish", () => {
    expect(Object.keys(MODE_SEARCH_WORDS).sort()).toEqual([...MODE_IDS].sort());
    expect(Object.keys(SHELF_SEARCH_WORDS).sort()).toEqual([...MODE_SHELF_IDS].sort());
    for (const [id, words] of [...Object.entries(MODE_SEARCH_WORDS), ...Object.entries(SHELF_SEARCH_WORDS)]) {
      for (const locale of SEARCH_LOCALES) {
        const list = words[locale].split(" ");
        expect(list.length, `${id} ${locale}`).toBeGreaterThanOrEqual(2);
        expect(list.length, `${id} ${locale}`).toBeLessThanOrEqual(8);
        expect(words[locale], `${id} ${locale}`).toBe(words[locale].toLowerCase().trim());
        expect(new Set(list).size, `${id} ${locale}`).toBe(list.length);
      }
    }
    expect(modeSearchWords("fightLeague", "pl")).toBe(`${MODE_SEARCH_WORDS.fightLeague.pl} ${MODE_SEARCH_WORDS.fightLeague.en} fight League`);
    expect(modeSearchWords("fightLeague", "en")).toBe(`${MODE_SEARCH_WORDS.fightLeague.en} fight League`);
  });

  // --- mode-search --- (round three S2.3) the games and the genres people name when they look for what a mode shows
  it("finds the games a visitor names: plinko, tetris, breakout, pong, countries, who wins, asmr", () => {
    expect(find("en", "plinko")[0]).toBe("drop");
    expect(find("en", "tetris")[0]).toBe("perfectFit");
    expect(find("en", "breakout")[0]).toBe("brickRebuild");
    expect(find("en", "pong")[0]).toBe("paddle");
    expect(find("en", "2048")[0]).toBe("mergeRing");
    expect(find("en", "geometry dash")).toEqual(["runner"]);
    expect(find("pl", "kraje")[0]).toBe("landClaim");
    expect(find("es", "países")[0]).toBe("landClaim");
    expect(find("en", "who wins")).toEqual(modesOnShelf("battle"));
    expect(find("pl", "kto wygra")).toEqual(modesOnShelf("battle"));
    expect(find("es", "quién gana")).toEqual(modesOnShelf("battle"));
    expect(find("en", "asmr")).toEqual(modesOnShelf("loops"));
    expect(find("pl", "relaks")).toEqual(modesOnShelf("loops"));
    expect(find("es", "relajante")).toEqual(modesOnShelf("loops"));
    // (an English game's name answers on every page, as the English words do)
    for (const locale of ["pl", "es"] as const) expect(find(locale, "plinko"), locale).toEqual(["drop"]);
  });

  // --- mode-search --- (round three, after the merge) the wall and the picker read the games' names from the Blueprints
  // messages (labGameNames), not from the catalog: they are exactly the catalog's games, in its order, in every language
  it("reads Mode Lab's search words from the Blueprints messages: every game of the catalog, and nothing else", () => {
    for (const locale of SEARCH_LOCALES) {
      const names = BLUEPRINT_CATALOG_IDS.map((id) => (CATALOGS[locale].Blueprints as Record<string, { name: string }>)[id].name);
      expect(labGameNames(CATALOGS[locale].Blueprints), locale).toBe(names.join(" "));
      expect(Object.keys(CATALOGS[locale].Blueprints as object), locale).toEqual([...BLUEPRINT_CATALOG_IDS]);
    }
    expect(labGameNames(undefined)).toBe("");
    expect(labGameNames({ a: { name: "" }, b: "text", c: null })).toBe("");
  });

  // --- mode-search --- (round three S2.3) the wall and the picker hand Mode Lab its games' names (from the catalog, so a new
  // game comes along), and they count as its search words: below every mode's own name
  it("finds Mode Lab by the name of each of its games in the page's language, and changes no other list", () => {
    const labWords = (locale: keyof typeof CATALOGS) => BLUEPRINT_CATALOG_IDS.map((id) => (CATALOGS[locale].Blueprints as Record<string, { name: string }>)[id].name).join(" ");
    const withLab = (locale: keyof typeof CATALOGS): ModeSearchItem[] => itemsOf(locale).map((item) => (item.id === "blueprint" ? { ...item, words: labWords(locale) } : item));
    const findLab = (locale: keyof typeof CATALOGS, query: string) => searchModes(withLab(locale), query, locale);
    for (const q of ["ring breaker", "thin ice", "hot potato", "peg race", "tier climb", "grow or go"]) expect(findLab("en", q)[0], q).toBe("blueprint");
    expect(findLab("pl", "cienki lód")[0]).toBe("blueprint");
    expect(findLab("es", "hielo fino")[0]).toBe("blueprint");
    for (const locale of SEARCH_LOCALES) {
      for (const id of BLUEPRINT_CATALOG_IDS) {
        const name = (CATALOGS[locale].Blueprints as Record<string, { name: string }>)[id].name;
        expect(findLab(locale, name)[0], `${locale} "${name}"`).toBe("blueprint");
      }
    }
    // (without them, as before: a game's name finds nothing)
    expect(find("en", "thin ice")).toEqual([]);
    expect(find("en", "hot potato")).toEqual([]);
    // a race now lists Peg Race's Mode Lab last
    expect(findLab("en", "race")).toEqual(["race", "maze", "blueprint"]);
    expect(findLab("en", "races")).toEqual(["race", "maze", "blueprint"]);
    expect(findLab("pl", "wyscig")).toEqual(["race", "maze", "blueprint"]);
    // every mode's own name still comes first, in every language and by its English name on the other pages
    for (const locale of SEARCH_LOCALES) for (const item of withLab(locale)) expect(findLab(locale, item.name)[0], `${locale} "${item.name}"`).toBe(item.id);
    for (const locale of ["pl", "es"] as const) for (const item of itemsOf("en")) expect(findLab(locale, item.name)[0], `${locale} "${item.name}"`).toBe(item.id);
    // and the lists a visitor gets for what they want to see are the same
    const same: [keyof typeof CATALOGS, string][] = [["en", "fight"], ["en", "merge"], ["en", "loop"], ["en", "music"], ["en", "countdown"], ["en", "duel"], ["en", "dvd"], ["en", "ctf"], ["en", "rhythm"], ["en", "smash"], ["en", "pendulum"], ["en", "battle"], ["en", "who wins"], ["en", "asmr"], ["pl", "walka"], ["pl", "petla"], ["es", "pelea"], ["es", "musica"]];
    for (const [locale, q] of same) expect(findLab(locale, q), `${locale} ${q}`).toEqual(find(locale, q));
    expect(findLab("en", "glass").slice(0, 2)).toEqual(["glass", "spiralGlass"]);
  });

  // --- mode-search --- (round three, fix) a game's English name answers on the Polish and the Spanish page too, as every
  // mode's English words do; the English names are a constant, pinned here to the English messages (a new game fails until
  // its name is added). String Battle's presets are country battles, so "countries" finds it after Land Claim, the countries mode.
  it("finds Mode Lab by a game's English name on every page, and String Battle by its countries", () => {
    expect(LAB_GAME_NAMES_EN).toBe(labGameNames(en.Blueprints));
    expect(labGameNames(en.Blueprints, "en")).toBe(labGameNames(en.Blueprints));
    for (const locale of ["pl", "es"] as const) {
      expect(labGameNames(CATALOGS[locale].Blueprints, locale), locale).toBe(`${labGameNames(CATALOGS[locale].Blueprints)} ${LAB_GAME_NAMES_EN}`);
      const items = itemsOf(locale).map((item) => (item.id === "blueprint" ? { ...item, words: labGameNames(CATALOGS[locale].Blueprints, locale) } : item));
      for (const q of ["thin ice", "last one in"]) expect(searchModes(items, q, locale)[0], `${locale} "${q}"`).toBe("blueprint");
      for (const id of BLUEPRINT_CATALOG_IDS) {
        const name = (en.Blueprints as Record<string, { name: string }>)[id].name;
        expect(searchModes(items, name, locale)[0], `${locale} "${name}"`).toBe("blueprint");
      }
      // (every mode's own name, in this language and in English, still comes first)
      for (const item of items) expect(searchModes(items, item.name, locale)[0], `${locale} "${item.name}"`).toBe(item.id);
      for (const item of itemsOf("en")) expect(searchModes(items, item.name, locale)[0], `${locale} "${item.name}"`).toBe(item.id);
    }
    for (const locale of SEARCH_LOCALES) expect(find(locale, "countries"), locale).toEqual(["landClaim", "stringBattle"]);
    for (const locale of SEARCH_LOCALES) expect(find(locale, "nations"), locale).toEqual(["landClaim", "stringBattle"]);
    expect(find("pl", "kraje")).toEqual(["landClaim", "stringBattle"]);
    expect(find("pl", "państwa")).toEqual(["landClaim", "stringBattle"]);
    expect(find("es", "países")).toEqual(["landClaim", "stringBattle"]);
    expect(find("es", "naciones")).toEqual(["landClaim", "stringBattle"]);
    // ("flags" stays Capture the Flag's)
    expect(find("en", "flag")).toEqual(["ctf"]);
  });
});

/* --- mode-shelves --- the command palette lists the modes and Change mode next to the groups and the settings */
describe("command palette: the modes", () => {
  const names = en.Modes as unknown as Record<string, { name: string }>;
  const entries: PaletteEntry[] = [
    { kind: "section", section: "mode", key: "mode", label: "Mode", sectionLabel: "Mode" },
    { kind: "section", section: "ball", key: "ball", label: "Ball & Physics", sectionLabel: "Ball & Physics" },
    { kind: "control", section: "ball", key: "gravity", label: "Gravity", sectionLabel: "Ball & Physics" },
    { kind: "control", section: "ball", key: "ballSize", label: "Ball Size", sectionLabel: "Ball & Physics" },
    { kind: "action", section: "mode", key: "changeMode", label: "Change mode", sectionLabel: "" },
    ...modesOnShelf("all").map((id): PaletteEntry => ({ kind: "mode", section: "mode", key: id, label: names[id].name, sectionLabel: "", words: modeSearchWords(id, "en") })),
  ];
  const keys = (query: string, kind?: PaletteEntry["kind"]) => paletteMatches(entries, query, 200).filter((e) => !kind || e.kind === kind).map((e) => e.key);

  it("lists the groups and Change mode for an empty query, and no mode", () => {
    expect(keys("")).toEqual(["mode", "ball", "changeMode"]);
  });

  it("finds a mode by its name and by its search words", () => {
    expect(keys("pendulum", "mode")).toEqual(["pendulum", "doublePendulum", "drawingMachine"]);
    expect(keys("merge ring")).toEqual(["mergeRing"]);
    expect(keys("duel", "mode")).toEqual(["fightLeague", "stringBattle"]);
    expect(keys("change")).toEqual(["changeMode"]);
  });

  // --- review fix (mode-shelves) --- the palette's mode entries carry the shelf's words too (Controls.tsx hands it modePaletteWords)
  it("finds the modes of a shelf by the shelf's words, as the picker does, in every language", () => {
    const CATALOGS = { en, pl, es } as const;
    const modeKeys = (locale: keyof typeof CATALOGS, query: string) => {
      const local = CATALOGS[locale].Modes as unknown as Record<string, { name: string }>;
      const list: PaletteEntry[] = [
        { kind: "control", section: "ball", key: "gravity", label: "Gravity", sectionLabel: "Ball & Physics" },
        ...modesOnShelf("all").map((id): PaletteEntry => ({ kind: "mode", section: "mode", key: id, label: local[id].name, sectionLabel: "", words: modePaletteWords(id, locale) })),
      ];
      return paletteMatches(list, query, 200).filter((e) => e.kind === "mode").map((e) => e.key);
    };
    expect(modePaletteWords("fightLeague", "pl")).toBe(`${modeSearchWords("fightLeague", "pl")} ${SHELF_SEARCH_WORDS.battle.pl} ${SHELF_SEARCH_WORDS.battle.en}`);
    expect(modePaletteWords("fightLeague", "en")).toBe(`${modeSearchWords("fightLeague", "en")} ${SHELF_SEARCH_WORDS.battle.en}`);
    expect([...modeKeys("en", "fight")].sort()).toEqual([...modesOnShelf("battle")].sort());
    expect(modeKeys("en", "fight")[0]).toBe("fightLeague");
    expect([...modeKeys("en", "loop")].sort()).toEqual([...modesOnShelf("loops")].sort());
    expect([...modeKeys("en", "merge")].sort()).toEqual([...modesOnShelf("smash")].sort());
    expect(modeKeys("en", "merge")[0]).toBe("mergeRing");
    expect(modeKeys("en", "music")).toEqual(expect.arrayContaining(modesOnShelf("music")));
    expect([...modeKeys("pl", "walka")].sort()).toEqual([...modesOnShelf("battle")].sort());
    expect([...modeKeys("pl", "pętla")].sort()).toEqual([...modesOnShelf("loops")].sort());
    expect([...modeKeys("es", "pelea")].sort()).toEqual([...modesOnShelf("battle")].sort());
    // a setting's name still lists no mode, with the shelves' words in
    for (const q of ["grav", "gravity", "gravity variation", "export project", "speed", "size", "wall", "trail"]) for (const locale of SEARCH_LOCALES) expect(modeKeys(locale, q), `${locale} ${q}`).toEqual([]);
  });

  it("does not answer to a setting's or a group's name with every mode", () => {
    // (the smoke suite types "grav" in Classic and expects one Gravity and no mode among the options)
    for (const q of ["grav", "gravity", "gravity variation", "export project", "speed", "size", "wall", "trail"]) expect(keys(q, "mode"), q).toEqual([]);
    expect(keys("mode", "mode")).toEqual(["blueprint"]); // Mode Lab, by its own name
    expect(keys("mode")).toEqual(expect.arrayContaining(["mode", "changeMode"]));
  });
});

/* --- mode-shelves --- the picker's Recent row */
describe("recent modes", () => {
  it("reads only a list of known mode ids, each once, at most six", () => {
    expect(RECENT_MODES_MAX).toBe(6);
    for (const raw of [null, undefined, "", "not json", "{}", '"classic"', "42"]) expect(parseRecentModes(raw), String(raw)).toEqual([]);
    expect(parseRecentModes('["fightLeague","nope",7,null,"classic","fightLeague","__proto__"]')).toEqual(["fightLeague", "classic"]);
    expect(parseRecentModes(JSON.stringify(MODE_IDS))).toEqual(MODE_IDS.slice(0, 6));
  });

  it("puts a pick first, once, and drops the oldest past six", () => {
    expect(withRecentMode([], "classic")).toEqual(["classic"]);
    expect(withRecentMode(["classic", "drop"], "drop")).toEqual(["drop", "classic"]);
    const six: ModeId[] = ["classic", "drop", "box", "glass", "grow", "lines"];
    expect(withRecentMode(six, "paint")).toEqual(["paint", "classic", "drop", "box", "glass", "grow"]);
  });

  it("remembers a pick with the mode it replaces, in this browser's storage only, and works without one", () => {
    // Node has no window: nothing is read, nothing is thrown
    expect(readRecentModes()).toEqual([]);
    expect(() => rememberRecentMode("classic", "drop")).not.toThrow();
    const store = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) } });
    try {
      rememberRecentMode("fightLeague", "classic"); // (Classic came from a link: it was never picked, and is the way back)
      expect(readRecentModes()).toEqual(["fightLeague", "classic"]);
      rememberRecentMode("drop", "fightLeague");
      rememberRecentMode("drop", "drop");
      rememberRecentMode("mergeRing");
      expect(readRecentModes()).toEqual(["mergeRing", "drop", "fightLeague", "classic"]);
      expect([...store.keys()]).toEqual([RECENT_MODES_KEY]);
      expect(JSON.parse(store.get(RECENT_MODES_KEY) ?? "null")).toEqual(["mergeRing", "drop", "fightLeague", "classic"]);
      // a storage that refuses (private mode, a full quota)
      vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } });
      expect(readRecentModes()).toEqual([]);
      expect(() => rememberRecentMode("classic", "drop")).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("aspectRatioLabel", () => {
  it("reduces an export resolution to its ratio", () => {
    expect(aspectRatioLabel("1080x1920")).toBe("9:16");
    expect(aspectRatioLabel("1920x1080")).toBe("16:9");
    expect(aspectRatioLabel("1280x720")).toBe("16:9");
    expect(aspectRatioLabel("500x500")).toBe("1:1");
    expect(aspectRatioLabel("1080 × 1350")).toBe("4:5");
  });
  it("gives nothing for an unreadable value", () => {
    expect(aspectRatioLabel("")).toBe("");
    expect(aspectRatioLabel("wide")).toBe("");
    expect(aspectRatioLabel("0x100")).toBe("");
  });
});

describe("paletteMatches", () => {
  const entries: PaletteEntry[] = [
    { kind: "section", section: "ball", key: "ball", label: "Ball & Physics", sectionLabel: "Ball & Physics" },
    { kind: "section", section: "sound", key: "sound", label: "Custom Sound", sectionLabel: "Custom Sound" },
    { kind: "control", section: "ball", key: "gravity", label: "Gravity", sectionLabel: "Ball & Physics" },
    { kind: "control", section: "ball", key: "ballSpeed", label: "Ball Speed", sectionLabel: "Ball & Physics" },
    { kind: "control", section: "wall", key: "rotatingGravity", label: "Rotating Gravity", sectionLabel: "Wall Settings" },
    { kind: "control", section: "sound", key: "wallBreakSound", label: "Dźwięk przebicia ściany", sectionLabel: "Własny dźwięk" },
  ];
  it("lists the sections for an empty query", () => {
    expect(paletteMatches(entries, "  ").map((e) => e.key)).toEqual(["ball", "sound"]);
  });
  it("ranks a label that starts with the query first", () => {
    expect(paletteMatches(entries, "grav").map((e) => e.key)).toEqual(["gravity", "rotatingGravity"]);
  });
  it("matches every word, in the label, the section name or the key", () => {
    expect(paletteMatches(entries, "ball speed").map((e) => e.key)[0]).toBe("ballSpeed");
    expect(paletteMatches(entries, "physics grav").map((e) => e.key)).toEqual(["gravity"]);
    expect(paletteMatches(entries, "zzz")).toEqual([]);
  });
  it("folds diacritics, so plain typing finds Polish and Spanish labels", () => {
    expect(paletteMatches(entries, "dzwiek sciany").map((e) => e.key)).toEqual(["wallBreakSound"]);
    expect(paletteMatches(entries, "wlasny").map((e) => e.key)).toContain("wallBreakSound");
  });
  it("stops at the limit", () => {
    expect(paletteMatches(entries, "a", 2)).toHaveLength(2);
  });
});

describe("paletteControlEntries", () => {
  const groups: PaletteGroup[] = [
    { section: "mode", label: "Mode", keys: ["boxGravity"] },
    { section: "ball", label: "Ball & Physics", keys: ["gravity", "gravity", "noLabel", "gravityAlias", "ballPhysics", "ballSpeed"] },
    { section: "wall", label: "Wall Settings", keys: ["gravity", "wallCount"] },
  ];
  const labels: Record<string, string> = { boxGravity: "Gravity", gravity: "Gravity", gravityAlias: "gravity ", ballPhysics: "Ball & Physics", ballSpeed: "Ball Speed", wallCount: "Wall Count" };
  const entries = paletteControlEntries(groups, (key) => labels[key] ?? null);
  it("keep a key once, skip keys without a label and one of two labels alike in a group", () => {
    expect(entries.map((e) => `${e.section}:${e.key}`)).toEqual(["mode:boxGravity", "ball:gravity", "ball:ballSpeed", "wall:wallCount"]);
  });
  it("leave out a control named like its own group (the group's entry covers it)", () => {
    expect(entries.some((e) => e.key === "ballPhysics")).toBe(false);
  });
  it("carry the group's name as the section label", () => {
    expect(entries.find((e) => e.key === "ballSpeed")).toEqual({ kind: "control", section: "ball", key: "ballSpeed", label: "Ball Speed", sectionLabel: "Ball & Physics" });
  });
});

describe("command palette: what each mode offers (review fix)", () => {
  const PANEL: Omit<PanelShown, "mode"> = { ballPicture: false, showTrails: true, glassGates: false, wobblyWalls: false, simulationFound: false, bannerText: false, arenas: false, teams: false, captions: false, videoBackground: false, videoBeats: true, batch: true, bot: true };
  const railOf = (mode: ModeId): ControlSection[] => ["ball", "wall", "visual", "sound", "teams", ...(supportsObstacles(mode) ? (["obstacles"] as const) : []), "captions", "timeline", "arenas", "recording"];
  const entriesOf = (mode: ModeId, extra: Partial<PanelShown> = {}, catalog: { Controls: unknown } = en) => {
    const controls = catalog.Controls as Record<string, unknown>;
    const groups = paletteKeyGroups({ ...PANEL, ...extra, mode }, railOf(mode), true).map((g) => ({ ...g, label: g.section }));
    return paletteControlEntries(groups, (key) => (typeof controls[key] === "string" ? (controls[key] as string) : null));
  };
  const where = (entries: PaletteEntry[], label: string) => entries.filter((e) => e.label === label).map((e) => `${e.section}:${e.key}`);

  it("offer one Gravity in Classic and no other mode's gravity (Bouncing Shapes', Ball Drop's, the orbs', the pendulum's, the vortex's)", () => {
    const classic = entriesOf("classic");
    expect(where(classic, "Gravity")).toEqual(["ball:gravity"]);
    for (const key of ["boxGravity", "dropGravityVariation", "cpGravity", "dpGravity", "vxGravity"]) expect(classic.some((e) => e.key === key), key).toBe(false);
    expect(paletteMatches(classic, "grav").map((e) => e.label)).toEqual(["Gravity", "Rotating Gravity"]);
  });

  it("offer a mode's own block under the Mode group, in that mode only", () => {
    expect(where(entriesOf("box"), "Gravity")).toEqual(["mode:boxGravity", "ball:gravity"]);
    expect(where(entriesOf("drop"), "Gravity Variation")).toEqual(["mode:dropGravityVariation"]);
    expect(where(entriesOf("accumulation"), "Spikes")).toEqual(["mode:spikes"]);
    expect(entriesOf("classic").some((e) => e.section === "mode")).toBe(false);
    for (const mode of MODE_IDS) {
      const entries = entriesOf(mode);
      const own = new Set(MODE_BLOCK_KEYS[mode] ?? []);
      for (const e of entries) {
        if (MODE_BLOCK_KEY_SET.has(e.key)) expect(own.has(e.key) && e.section === "mode", `${mode} ${e.section}:${e.key}`).toBe(true);
      }
      // one entry per label in a group
      const seen = new Set<string>();
      for (const e of entries) {
        const id = `${e.section}:${e.label.toLowerCase()}`;
        expect(seen.has(id), `${mode} ${id}`).toBe(false);
        seen.add(id);
      }
    }
  });

  it("leave out what the mode or a setting hides: Wall Count, Ball Count, the arena editor, the caption form, Add Team", () => {
    expect(entriesOf("classic").some((e) => e.key === "wallCount")).toBe(true);
    for (const mode of ["accumulation", "box", "drop"] as const) expect(entriesOf(mode).some((e) => e.key === "wallCount"), mode).toBe(false);
    expect(wallControlsOf("grow")).toEqual({ wallCount: false, thickness: true, gapControls: true, gapSize: false });
    expect(entriesOf("classic").some((e) => e.key === "ballCount")).toBe(true);
    expect(entriesOf("box").some((e) => e.key === "ballCount")).toBe(false);
    expect(entriesOf("classic").some((e) => e.key === "twoBalls")).toBe(false); // (a search alias of the Ball Count)
    expect(entriesOf("classic").some((e) => e.key === "splitArenaGravity")).toBe(false);
    expect(entriesOf("classic", { arenas: true }).some((e) => e.key === "splitArenaGravity")).toBe(true);
    expect(entriesOf("classic").some((e) => e.key === "captionStart")).toBe(false);
    expect(entriesOf("classic", { captions: true }).some((e) => e.key === "captionStart")).toBe(true);
    expect(entriesOf("classic").some((e) => e.key === "teamAdd")).toBe(false);
    expect(entriesOf("classic", { teams: true }).some((e) => e.key === "teamAdd")).toBe(true);
    expect(entriesOf("classic").some((e) => e.key === "vbVideoOpacity")).toBe(false);
    expect(entriesOf("classic", { videoBackground: true }).some((e) => e.key === "vbVideoOpacity")).toBe(true);
    expect(entriesOf("classic").some((e) => e.key === "timeline")).toBe(false); // (the Timeline group's own word)
    expect(sectionKeyShown("ballColor", { ...PANEL, mode: "classic", ballPicture: true }, false)).toBe(false);
    expect(sectionKeyShown("multiplierPickups", { ...PANEL, mode: "drop" }, false)).toBe(false);
  });

  it("keep the Project file's entries under Saved Presets", () => {
    expect(where(entriesOf("classic"), "Export project")).toEqual(["presets:exportProject"]);
  });

  it("name every entry in Polish and Spanish too", () => {
    for (const mode of MODE_IDS) {
      for (const e of entriesOf(mode)) {
        for (const [lang, catalog] of [["pl", pl], ["es", es]] as const) expect(typeof (catalog.Controls as Record<string, unknown>)[e.key], `${lang} ${mode} ${e.key}`).toBe("string");
      }
    }
  });

  it("know the block of every mode that has one in the Mode group (Controls.tsx modeSpecific())", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "simulator", "Controls.tsx"), "utf8");
    const body = src.slice(src.indexOf("const modeSpecific = () => {"), src.indexOf("default:", src.indexOf("const modeSpecific = () => {")));
    const modes = [...body.matchAll(/case "(\w+)":/g)].map((m) => m[1]);
    expect(modes.length).toBeGreaterThan(20);
    for (const mode of modes) expect(MODE_BLOCK_KEYS[mode as ModeId]?.length ?? 0, mode).toBeGreaterThan(0);
    expect(src).toContain("const walls = wallControlsOf(s.mode);");
  });
});

describe("SiteRedesign messages", () => {
  it("have the same keys in English, Polish and Spanish", () => {
    const keys = (m: { SiteRedesign: unknown }) => flat(m.SiteRedesign as Tree).sort();
    expect(keys(pl)).toEqual(keys(en));
    expect(keys(es)).toEqual(keys(en));
  });
  it("keep the hero headline at eight words or fewer", () => {
    for (const m of [en, pl, es]) expect(m.SiteRedesign.hero.title.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(8);
  });
  // --- modes-index --- (round three S2.3) the footer lists the modes index, under the index's own name
  // --- plate-redesign --- the Modes column is gone: the index is a link of the Product group, before Project and Legal
  it("name the modes index in the footer as the index names itself, and the footer links it", () => {
    for (const m of [en, pl, es]) expect(m.SiteRedesign.footer.allModes).toBe(m.ModePage.index.badge);
    const footer = fs.readFileSync(path.join(__dirname, "..", "src", "components", "site", "Footer.tsx"), "utf8");
    expect(footer).toMatch(/<Link href=\{MODE_PAGES_PATH\} className=\{linkClass\} data-testid="footer-all-modes">\s*\{s\("footer\.allModes"\)\}/);
    const link = footer.indexOf('data-testid="footer-all-modes"');
    expect(footer.indexOf('{s("footer.product")}</h2>')).toBeGreaterThan(-1);
    expect(link).toBeGreaterThan(footer.indexOf('{s("footer.product")}</h2>'));
    expect(footer.indexOf("{lists.map(")).toBeGreaterThan(-1);
    expect(link).toBeLessThan(footer.indexOf("{lists.map("));
    expect(footer.indexOf('s("footer.allModes")')).toBeLessThan(footer.indexOf('s("footer.legal")'));
  });
});

describe("design rules", () => {
  const SRC = path.join(__dirname, "..", "src");
  const css = fs.readFileSync(path.join(SRC, "app", "globals.css"), "utf8");
  /** The body of the first rule that starts with `head` (to its closing brace at the start of a line or after two spaces). */
  const rule = (head: string): string => {
    const at = css.indexOf(head);
    expect(at, head).toBeGreaterThanOrEqual(0);
    const open = css.indexOf("{", at);
    let depth = 0;
    for (let k = open; k < css.length; k++) {
      if (css[k] === "{") depth++;
      else if (css[k] === "}" && --depth === 0) return css.slice(open + 1, k);
    }
    throw new Error(`unclosed rule: ${head}`);
  };
  const tokens = (body: string): Record<string, string> => Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const theme = tokens(rule("@theme {"));
  const plate = tokens(rule('[data-ground="plate"],\n  :root:has(body > [data-ground="plate"]) {'));
  const paper = tokens(rule('[data-ground="paper"] {'));

  // --- plate-redesign --- one family, Archivo, in two subset files, and the ampersand of Hanken Grotesk: the files, their two
  // licence texts and nothing of the three families before them
  it("load the fonts from src/fonts, with their OFL licences next to them", () => {
    const dir = path.join(__dirname, "..", "src", "fonts");
    const files = fs.readdirSync(dir);
    for (const subset of ["latin", "latin-ext"]) {
      expect(files).toContain(`archivo-${subset}-wdth-normal.woff2`);
    }
    expect(files).toContain("ampersand-hanken.woff2");
    expect(files.filter((f) => /^OFL-.*\.txt$/.test(f))).toHaveLength(2);
    expect(files.sort()).toEqual(["OFL-Archivo.txt", "OFL-HankenGrotesk.txt", "ampersand-hanken.woff2", "archivo-latin-ext-wdth-normal.woff2", "archivo-latin-wdth-normal.woff2"]);
    expect(FONT_LICENCES).toEqual([
      { name: "Archivo", file: "OFL-Archivo.txt" },
      { name: "Hanken Grotesk", file: "OFL-HankenGrotesk.txt" },
    ]);
    for (const { name, file } of FONT_LICENCES) {
      const text = fs.readFileSync(path.join(dir, file), "utf8");
      expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
      expect(text).toMatch(new RegExp(`Copyright .* The ${name} Project Authors`));
    }
    for (const layout of ["app/[locale]/layout.tsx", "app/(static)/layout.tsx"]) expect(fs.readFileSync(path.join(__dirname, "..", "src", layout), "utf8")).not.toMatch(/fonts\.googleapis/);
  });

  // --- plate-redesign --- the faces are written in globals.css (one hashed file a font, shared by both families) and listed
  // as data in src/app/fonts.ts: the two say the same, face by face
  it("declare in globals.css the very faces src/app/fonts.ts lists: Archivo and its narrow alias for a canvas", () => {
    const declared = [...css.matchAll(/@font-face \{([^}]*)\}/g)]
      .map((m) => tokensOf(m[1]))
      .filter((f) => f["font-family"] !== `"${FALLBACK_FONT_FAMILY}"`)
      .map((f) => ({ family: f["font-family"].replace(/"/g, ""), file: /^url\("\.\.\/fonts\/([^"]+)"\) format\("woff2"\)$/.exec(f.src)?.[1], weight: f["font-weight"], stretch: f["font-stretch"], range: f["unicode-range"], style: f["font-style"], display: f["font-display"] }));
    expect(declared).toEqual(FONT_FACES.map((f) => ({ ...f, style: "normal", display: "swap" })));
    expect(FONT_FACES.map((f) => `${f.family}|${f.file}|${f.stretch}`)).toEqual([
      "Archivo|archivo-latin-wdth-normal.woff2|62% 125%",
      "Archivo|archivo-latin-ext-wdth-normal.woff2|62% 125%",
      "Archivo|ampersand-hanken.woff2|62% 125%",
      "Archivo Clip|archivo-latin-wdth-normal.woff2|62%",
      "Archivo Clip|archivo-latin-ext-wdth-normal.woff2|62%",
      "Archivo Clip|ampersand-hanken.woff2|62%",
    ]);
    for (const f of FONT_FACES) expect(f.weight).toBe("100 900");
    // the ampersand face covers the one character, and neither Archivo file is asked for it
    expect(FONT_RANGES.ampersand).toBe("U+0026");
    const covers = (range: string, cp: number) => range.split(",").some((part) => { const [a, b = a] = part.replace("U+", "").split("-").map((h) => parseInt(h, 16)); return cp >= a && cp <= b; });
    expect(covers(FONT_RANGES.latin, 0x26)).toBe(false);
    expect(covers(FONT_RANGES.latinExt, 0x26)).toBe(false);
    // an English page never asks for the latin-ext file: no character of the latin file is in its range (the space, the digits, a-z)
    for (let cp = 0x20; cp <= 0xff; cp++) expect(covers(FONT_RANGES.latinExt, cp), cp.toString(16)).toBe(false);
    for (const ch of "ąćęłńóśźżĄĆĘŁŃÓŚŹŻáéíñúü¿¡") expect(covers(FONT_RANGES.latin, ch.codePointAt(0)!) || covers(FONT_RANGES.latinExt, ch.codePointAt(0)!), ch).toBe(true);
    // one family everywhere: the old role names are gone (and Tailwind's own mono and serif stacks with them), and the numbers ask for tabular figures
    expect(theme["--font-sans"]).toBe(`"${FONT_FAMILY}", "${FALLBACK_FONT_FAMILY}", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`);
    for (const [alias, value] of [["--font-display", undefined], ["--font-heading", undefined], ["--font-mono", "initial"], ["--font-serif", "initial"]] as const) expect(theme[alias], alias).toBe(value);
    expect(Object.keys(theme).filter((name) => name.startsWith("--font-") && !name.startsWith("--font-weight-"))).toEqual(["--font-sans", "--font-mono", "--font-serif"]);
    expect(css).toMatch(/@utility num \{\s*font-family: var\(--font-sans\);\s*font-variant-numeric: tabular-nums lining-nums;\s*\}/);
    expect(CLIP_FONT_FAMILY).toBe("Archivo Clip");
    expect(css).not.toMatch(/Space Grotesk|JetBrains|next\/font/);
    expect(fs.readFileSync(path.join(SRC, "app", "fonts.ts"), "utf8")).not.toMatch(/from "next\/font/);
  });

  // --- plate-redesign --- the two grounds: PAPER is the theme's default, PLATE the scope of the studio, and each gives every
  // colour name, the solid button's name for the ink included (a custom property that names another is settled where it is declared)
  const COLOURS = ["bg", "surface-1", "surface-2", "surface-3", "line", "line-strong", "ink", "ink-2", "ink-3", "ok", "warn", "danger"] as const;
  const ALIASES = { "--color-accent": "var(--color-ink)", "--color-accent-strong": undefined, "--color-accent-dim": undefined, "--color-accent-ink": undefined, "--shadow-float": undefined };
  it("give the paper's colours by default and the plate's under data-ground, with the old names gone but the solid button's", () => {
    expect(Object.fromEntries(COLOURS.map((c) => [c, theme[`--color-${c}`]]))).toEqual({
      bg: "#f2f2ed", "surface-1": "#e8e8e2", "surface-2": "#deded7", "surface-3": "#d6d6ce", line: "#d6d6ce", "line-strong": "#74747a",
      ink: "#121214", "ink-2": "#45454b", "ink-3": "#5c5c63", ok: "#1f6a43", warn: "#7a5200", danger: "#b3261e",
    });
    expect(Object.fromEntries(COLOURS.map((c) => [c, plate[`--color-${c}`]]))).toEqual({
      bg: "#0b0b0d", "surface-1": "#141416", "surface-2": "#1c1c1f", "surface-3": "#28282c", line: "#2a2a2e", "line-strong": "#6c6c74",
      ink: "#f2f2ed", "ink-2": "#a8a8b0", "ink-3": "#8e8e97", ok: "#7fc79a", warn: "#e9b44c", danger: "#ff5d73",
    });
    for (const c of COLOURS) expect(paper[`--color-${c}`], c).toBe(theme[`--color-${c}`]);
    for (const [name, value] of Object.entries(ALIASES)) for (const scope of [theme, plate, paper]) expect(scope[name], name).toBe(value);
    expect(theme["--color-plate"]).toBe(plate["--color-bg"]);
    expect(rule('[data-ground="plate"],\n  :root:has(body > [data-ground="plate"]) {')).toMatch(/color-scheme: dark;/);
    expect(rule('[data-ground="paper"] {')).toMatch(/color-scheme: light;/);
    expect(css).toMatch(/:root \{\s*color-scheme: light;/);
    expect(rule("[data-ground] {")).toMatch(/background-color: var\(--color-bg\);\s*color: var\(--color-ink\);/);
    // no accent colour and no lime: nothing in the stylesheet is a colour of the old look
    expect(css).not.toMatch(/#b0f02a|#93d119|#c6ff3d|176 240 42|#f5f5f2/i);
    // radii 0 and 4, and no shadow or glow: every stock shadow is none
    for (const [name, value] of Object.entries(theme)) {
      if (name.startsWith("--radius-")) expect(["0px", "4px"], name).toContain(value);
      if (name.startsWith("--shadow-")) expect(value, name).toBe("0 0 #0000");
    }
    expect(theme["--radius-plate"]).toBe("0px");
    expect(theme["--radius-stage"]).toBeUndefined(); // (the stage's frame is a plate)
    expect(theme["--radius-control"]).toBe("4px");
    // the studio's page is the plate: its root and the frame it loads behind
    expect(fs.readFileSync(path.join(SRC, "app", "[locale]", "simulator", "page.tsx"), "utf8")).toMatch(/<div data-ground="plate" className="min-h-screen bg-bg text-ink">/);
    expect(fs.readFileSync(path.join(SRC, "app", "[locale]", "simulator", "layout.tsx"), "utf8")).toMatch(/<div data-ground="plate" className="min-h-screen bg-bg text-ink"/);
    for (const layout of ["app/[locale]/layout.tsx", "app/(static)/layout.tsx"]) expect(fs.readFileSync(path.join(SRC, layout), "utf8")).not.toMatch(/colorScheme|className=\{`dark/);
  });

  it("keep every ink readable on its grounds, and the state colours and the control border visible, on paper and on the plate", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    for (const [name, scope] of [["paper", theme], ["plate", plate]] as const) {
      const c = (token: string) => scope[`--color-${token}`];
      for (const ground of ["bg", "surface-1", "surface-2", "surface-3"]) {
        expect(ratio(c("ink"), c(ground)), `${name} ink on ${ground}`).toBeGreaterThanOrEqual(11);
        expect(ratio(c("ink-2"), c(ground)), `${name} ink-2 on ${ground}`).toBeGreaterThanOrEqual(5.9);
        expect(ratio(c("ink-3"), c(ground)), `${name} ink-3 on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const state of ["ok", "warn", "danger"]) for (const ground of ["bg", "surface-1", "surface-2"]) expect(ratio(c(state), c(ground)), `${name} ${state} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      // the one button: the ground's colour on the ink
      expect(ratio(c("bg"), c("ink")), `${name} button`).toBeGreaterThanOrEqual(15);
      // a control's border and the focus ring are seen against the page (WCAG 1.4.11)
      for (const ground of ["bg", "surface-1", "surface-2"]) expect(ratio(c("line-strong"), c(ground)), `${name} line-strong on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("carry the type scale, balanced titles and the 2 px ink focus ring", () => {
    const step = (name: string) => tokensOf(rule(`@utility type-${name} {`));
    expect(step("d1")).toEqual({ "font-size": "clamp(3.25rem, 7.4vw, 6.75rem)", "line-height": "0.93", "font-weight": "600", "font-stretch": "62%", "letter-spacing": "0", "text-wrap": "balance" });
    expect(step("d2")).toEqual({ "font-size": "clamp(2.875rem, 5.6vw, 5rem)", "line-height": "0.95", "font-weight": "600", "font-stretch": "62%", "letter-spacing": "0", "text-wrap": "balance" });
    expect(step("h2")).toEqual({ "font-size": "1.75rem", "line-height": "1.2", "font-weight": "500", "letter-spacing": "-0.012em" });
    expect(step("h3")).toEqual({ "font-size": "1.1875rem", "line-height": "1.3", "font-weight": "600", "letter-spacing": "-0.005em" });
    expect(step("lede")).toEqual({ "font-size": "clamp(1.125rem, 1.5vw, 1.3125rem)", "line-height": "1.45", "font-weight": "400", "text-wrap": "pretty" });
    expect(step("body")).toEqual({ "font-size": "1.0625rem", "line-height": "1.53", "font-weight": "400" });
    expect(step("caption")).toEqual({ "font-size": "0.875rem", "line-height": "1.46", "font-weight": "400" });
    expect(step("ui")).toEqual({ "font-size": "0.875rem", "line-height": "1.25" });
    expect(step("small")).toEqual({ "font-size": "0.8125rem", "line-height": "1.4" });
    // nothing under 12 px in the scale, and three weights
    for (const [name, value] of Object.entries(theme)) if (/^--text-[a-z0-9]+$/.test(name)) expect(parseFloat(value) * 16, name).toBeGreaterThanOrEqual(12);
    expect([theme["--font-weight-normal"], theme["--font-weight-medium"], theme["--font-weight-semibold"]]).toEqual(["400", "500", "600"]);
    expect(css).toMatch(/\n  h1 \{\s*text-wrap: balance;\s*\}/);
    expect(css).toMatch(/:focus-visible \{\s*outline: 2px solid var\(--color-ink\);\s*outline-offset: 2px;\s*\}/);
  });

  // --- plate-redesign --- the literal copies of the tokens, for what cannot read a stylesheet
  it("keep the literal copies with the tokens: the site's constants, the installed app's colours and the studio's theme colour", () => {
    expect(PAPER).toBe(theme["--color-bg"]);
    expect(INK).toBe(theme["--color-ink"]);
    expect(PLATE).toBe(plate["--color-bg"]);
    expect(PWA_THEME_COLOR).toBe(PAPER);
    expect(PWA_BACKGROUND_COLOR).toBe(PLATE);
    for (const layout of ["app/[locale]/layout.tsx", "app/(static)/layout.tsx"]) {
      const text = fs.readFileSync(path.join(SRC, layout), "utf8");
      expect(text).toMatch(/export const viewport: Viewport = \{ themeColor: PWA_THEME_COLOR \};/);
      expect(text).toMatch(/preloadSiteFont\(BASE_PATH\);/);
    }
    // (a Polish page asks for the file with its letters too: the narrow headline stood in the fallback's wide "ę" on a slow line)
    expect(fs.readFileSync(path.join(SRC, "app/[locale]/layout.tsx"), "utf8")).toMatch(/if \(locale === "pl"\) preloadPolishFont\(BASE_PATH\);/);
    // (the phone layout: the studio's page alone also covers the whole screen, and its stylesheet keeps it clear of a notch
    // and a home bar)
    expect(fs.readFileSync(path.join(SRC, "app", "[locale]", "simulator", "layout.tsx"), "utf8")).toMatch(/export const viewport: Viewport = \{ themeColor: PWA_BACKGROUND_COLOR, viewportFit: "cover" \};/);
    const sheet = fs.readFileSync(path.join(SRC, "app", "globals.css"), "utf8");
    expect(sheet).toMatch(/\[data-ground="plate"\]:has\(\.studio\) \{\s*padding-inline: env\(safe-area-inset-left, 0px\) env\(safe-area-inset-right, 0px\);/);
    expect(sheet).toMatch(/--studio-rail-h: calc\(56px \+ env\(safe-area-inset-bottom, 0px\)\);/);
  });
});

/** The declarations of one rule's body, by property. */
function tokensOf(body: string): Record<string, string> {
  return Object.fromEntries([...body.matchAll(/([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

/* --- panel-basics --- the words a visitor types for a setting: the panel's search and the palette find it by them */
describe("command palette and panel search: the words people type", () => {
  const PANEL: Omit<PanelShown, "mode"> = { ballPicture: false, showTrails: true, glassGates: false, wobblyWalls: false, simulationFound: false, bannerText: false, arenas: false, teams: false, captions: false, videoBackground: false, videoBeats: true, batch: true, bot: true };
  const railOf = (mode: ModeId): ControlSection[] => ["ball", "wall", "visual", "sound", "teams", ...(supportsObstacles(mode) ? (["obstacles"] as const) : []), "captions", "timeline", "arenas", "recording"];
  const entriesOf = (locale: "en" | "pl" | "es", catalog: { Controls: unknown }) => {
    const controls = catalog.Controls as Record<string, unknown>;
    const groups = paletteKeyGroups({ ...PANEL, mode: "classic" }, railOf("classic"), true).map((g) => ({ ...g, label: g.section }));
    return paletteControlEntries(groups, (key) => (typeof controls[key] === "string" ? (controls[key] as string) : null), (key) => settingSearchWords(key, locale) || undefined);
  };
  const found = (entries: PaletteEntry[], query: string) => paletteMatches(entries, query, 200).filter((e) => e.kind === "control").map((e) => e.key);

  it("finds a setting by the word a visitor types, in English on every page and in the page's language", () => {
    const english = entriesOf("en", en);
    expect(found(english, "colour")).toEqual(expect.arrayContaining(["ballColor", "wallColor", "colorTrail"]));
    expect(found(english, "color")).toEqual(expect.arrayContaining(["ballColor", "wallColor", "colorTrail"]));
    expect(found(english, "length")).toContain("videoDuration");
    expect(found(english, "seconds")).toContain("videoDuration");
    expect(found(english, "hook")).toEqual(["topText"]);
    expect(found(english, "logo")).toEqual(["customWatermark"]);
    expect(found(english, "share")).toContain("publish");
    expect(found(entriesOf("pl", pl), "długość")).toContain("videoDuration");
    expect(found(entriesOf("pl", pl), "length")).toContain("videoDuration");
    expect(found(entriesOf("es", es), "gancho")).toEqual(["topText"]);
    expect(settingSearchWords("topText", "es")).toBe(`${SETTING_SEARCH_WORDS.topText.es} ${SETTING_SEARCH_WORDS.topText.en}`);
    expect(settingSearchWords("topText", "en")).toBe(SETTING_SEARCH_WORDS.topText.en);
    expect(settingSearchWords("noSuchKey", "pl")).toBe("");
  });

  // --- plate-redesign --- "No settings match your search" for Ball Glow, a switch of the same page: a block of several rows was
  // found by the name of its first row alone
  it("finds every row of a block by the row's own name, in the page's language, whole and word by word", () => {
    const rows: Record<string, string[]> = { trails: ["trails", "ballGlow", "wallGlow"], colorTrail: ["colorTrail", "reactiveBg"], themeBackground: ["themeBackground", "themeBgColor"], videoResolution: ["resolutionTitle"], paintBeatSource: ["paintManualBpm"] };
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const controls = catalog.Controls as unknown as Record<string, string>;
      for (const [block, names] of Object.entries(rows)) {
        for (const name of names) {
          for (const query of [controls[name], controls[name].toUpperCase(), ...controls[name].split(" ")]) expect(settingMatches(query, block, controls[block] ?? "", locale), `${locale} ${block}: ${query}`).toBe(true);
        }
      }
    }
    expect(settingMatches("glow", "trails", "Trails", "en")).toBe(true);
    expect(settingMatches("glow gravity", "trails", "Trails", "en")).toBe(false);
    const panel = fs.readFileSync(path.join(__dirname, "..", "src", "components", "simulator", "Controls.tsx"), "utf8");
    expect(panel).toContain("return settingMatches(search, key, label, locale);");
    // (the rows the names above belong to stand in these two blocks)
    const block = (key: string) => panel.slice(panel.indexOf(`matches={matches} labelKey="${key}">`), panel.indexOf("</Searchable>", panel.indexOf(`matches={matches} labelKey="${key}">`)));
    for (const name of ["ballGlow", "wallGlow"]) expect(block("trails")).toContain(`"${name}"`);
    expect(block("colorTrail")).toContain('t("reactiveBg")');
  });

  it("keeps the words lower case, each once, and away from the queries the palette answers in one way", () => {
    for (const [key, words] of Object.entries(SETTING_SEARCH_WORDS)) {
      for (const locale of SEARCH_LOCALES) {
        const list = words[locale].split(" ");
        expect(words[locale], `${key} ${locale}`).toBe(words[locale].toLowerCase().trim());
        expect(new Set(list).size, `${key} ${locale}`).toBe(list.length);
      }
    }
    // (the smoke suite types "grav" in Classic and expects one Gravity; no setting's word is a mode's name)
    expect(found(entriesOf("en", en), "grav")).toEqual(["gravity", "rotatingGravity"]);
    const modeNames = MODE_IDS.map((id) => (en.Modes as unknown as Record<string, { name: string }>)[id].name.toLowerCase());
    for (const words of Object.values(SETTING_SEARCH_WORDS)) for (const word of words.en.split(" ")) expect(modeNames, word).not.toContain(word);
  });
});

