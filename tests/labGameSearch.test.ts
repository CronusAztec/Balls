import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { MODE_IDS } from "@/lib/physics/types";
import { LAB_GAME_MIN_SHARE, findLabGame, labGalleryLooks, labGameLook, labGamesOf, type LabGame } from "@/lib/modeSearch";
import { cardQuery } from "@/lib/thumbnails/heroMoments";
import { GALLERY } from "@/content/gallery";
import { BLUEPRINT_CATALOG_IDS } from "@/lib/blueprint/catalog"; // (only this test of the search reads the catalog: the pages read the messages)
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- lab-game-search --- (round four S3.1) A Mode Lab game opens by its own name on the landing page's wall, in the studio's
 * picker and in its palette (src/lib/modeSearch.ts findLabGame): the name in the page's language, and on the landing page in
 * Polish or Spanish the English name too; a query must start a name and hold 60% of its letters, so a word that names modes
 * opens no game. The games are the Blueprints messages, so a new game of the catalog joins with no edit of the search.
 */

const ROOT = path.resolve(__dirname, "..");
const CATALOGS = { en, pl, es } as const;
type Locale = keyof typeof CATALOGS;
const LOCALES = Object.keys(CATALOGS) as Locale[];
const names = (locale: Locale) => (CATALOGS[locale].Blueprints as Record<string, { name: string }>);
const LOOKS = labGalleryLooks(GALLERY);
/** The landing page's list (the page's names, the English ones off en, the gallery's looks), as src/app/[locale]/page.tsx builds it. */
const landing = (locale: Locale) => labGamesOf(CATALOGS[locale].Blueprints, locale === "en" ? undefined : en.Blueprints, LOOKS);
/** The studio's list (ModePicker.tsx, CommandPalette.tsx): the page's names alone, the look without the gallery. */
const studio = (locale: Locale) => labGamesOf(CATALOGS[locale].Blueprints);
const idOf = (games: readonly LabGame[], query: string) => findLabGame(games, query)?.id ?? null;

describe("lab-game-search: a Mode Lab game opens by its name", () => {
  it("reads the games from the Blueprints messages, whose keys are exactly the catalog's ids, in every language", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(CATALOGS[locale].Blueprints), locale).toEqual([...BLUEPRINT_CATALOG_IDS]);
      expect(landing(locale).map((g) => g.id), locale).toEqual([...BLUEPRINT_CATALOG_IDS]);
      expect(studio(locale).map((g) => g.id), locale).toEqual([...BLUEPRINT_CATALOG_IDS]);
      for (const game of landing(locale)) {
        const message = (CATALOGS[locale].Blueprints as Record<string, { name: string; line: string }>)[game.id];
        expect(game.name, `${locale} ${game.id}`).toBe(message.name);
        expect(game.line, `${locale} ${game.id}`).toBe(message.line);
        expect(game.line.length, `${locale} ${game.id}`).toBeGreaterThan(0);
      }
    }
    expect(labGamesOf(undefined)).toEqual([]);
    expect(labGamesOf({ a: { name: "" }, b: "text", c: null, d: { name: "Dee", line: "A line" } })).toEqual([{ id: "d", names: ["Dee"], name: "Dee", line: "A line", look: labGameLook("d") }]);
  });

  it("opens every game of the catalog from its name in en, pl and es, and from its English name on the landing page in pl and es", () => {
    for (const locale of LOCALES) {
      for (const id of BLUEPRINT_CATALOG_IDS) {
        const name = names(locale)[id].name;
        expect(idOf(landing(locale), name), `${locale} landing "${name}"`).toBe(id);
        expect(idOf(studio(locale), name), `${locale} studio "${name}"`).toBe(id);
        // folded and in any case: "cienki lod", "HIELO FINO"
        expect(idOf(landing(locale), name.toUpperCase()), `${locale} "${name.toUpperCase()}"`).toBe(id);
        expect(idOf(landing(locale), name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")), `${locale} folded "${name}"`).toBe(id);
        const english = names("en")[id].name;
        expect(idOf(landing(locale), english), `${locale} landing "${english}"`).toBe(id);
      }
    }
    // the plan's queries: a prefix with 60% of the name's letters
    expect(idOf(landing("en"), "last one")).toBe("lastIn");
    expect(idOf(landing("en"), "thin ice")).toBe("thinIce");
    expect(idOf(landing("pl"), "cienki")).toBe("thinIce");
    expect(idOf(landing("es"), "hielo fino")).toBe("thinIce");
    expect(idOf(landing("pl"), "thin ice")).toBe("thinIce");
    expect(idOf(studio("en"), "last one")).toBe("lastIn");
    expect(idOf(studio("pl"), "cienki")).toBe("thinIce");
    // a query still being typed opens nothing until it holds 60% of the name's letters: "hielo" is 5 of 9, "thin" 4 of 7
    expect(idOf(landing("es"), "hielo")).toBeNull();
    expect(idOf(landing("en"), "thin")).toBeNull();
    expect(idOf(landing("en"), "last  one ")).toBe("lastIn");
    expect(LAB_GAME_MIN_SHARE).toBe(0.6);
    // on a Polish or Spanish studio page the English name opens nothing (the page holds its own language's messages alone)
    expect(idOf(studio("pl"), "last one")).toBeNull();
    expect(idOf(studio("es"), "thin ice")).toBeNull();
  });

  it("opens no game for a word that names modes: peg, ring, ice, grow, glass, tier, colour", () => {
    for (const locale of LOCALES) {
      for (const q of ["peg", "ring", "ice", "grow", "glass", "tier", "colour", "", " ", "lab", "mode lab"]) {
        expect(idOf(landing(locale), q), `${locale} landing "${q}"`).toBeNull();
        expect(idOf(studio(locale), q), `${locale} studio "${q}"`).toBeNull();
      }
    }
  });

  it("opens no game for any mode's name, in any language", () => {
    for (const locale of LOCALES) {
      const modes = CATALOGS[locale].Modes as unknown as Record<string, { name: string }>;
      for (const mode of MODE_IDS) {
        for (const from of LOCALES) {
          const name = (CATALOGS[from].Modes as unknown as Record<string, { name: string }>)[mode].name;
          expect(idOf(landing(locale), name), `${locale} landing, ${from} "${name}"`).toBeNull();
        }
        expect(idOf(studio(locale), modes[mode].name), `${locale} studio "${modes[mode].name}"`).toBeNull();
      }
    }
  });

  it("opens a game on its gallery look with its picture, or on Mode Lab's card look with its blp and no seed", () => {
    const looks = GALLERY.filter((preset) => preset.mode === "blueprint");
    expect(Object.keys(LOOKS).sort()).toEqual([...new Set(looks.map((preset) => new URLSearchParams(preset.query).get("blp")))].filter(Boolean).sort());
    for (const game of landing("en")) {
      const preset = looks.find((p) => new URLSearchParams(p.query).get("blp") === game.id);
      if (preset) {
        expect(game.look, game.id).toBe(preset.query);
        expect(game.image, game.id).toBe(`/gallery/${preset.id}.webp`);
        expect(fs.existsSync(path.join(ROOT, "public", "gallery", `${preset.id}.webp`)), game.id).toBe(true);
      } else {
        // no picture at all, never Ring Breaker's (the Mode Lab card's)
        expect(game.image, game.id).toBeUndefined();
        expect(game.look, game.id).toBe(labGameLook(game.id));
      }
      const query = new URLSearchParams(game.look);
      expect(query.get("mode"), game.id).toBe("blueprint");
      expect(query.get("blp"), game.id).toBe(game.id);
    }
    // the studio opens every game on the card look, its blp and no seed
    const card = new URLSearchParams(cardQuery("blueprint"));
    for (const game of studio("en")) {
      const query = new URLSearchParams(game.look);
      expect(game.image, game.id).toBeUndefined();
      expect(query.get("blp"), game.id).toBe(game.id);
      expect(query.has("seed"), game.id).toBe(false);
      for (const [key, value] of card) if (key !== "blp" && key !== "seed") expect(query.get(key), `${game.id} ${key}`).toBe(value);
    }
    expect(labGameLook("thinIce", "mode=blueprint&glow=1&blp=thinIce&seed=3")).toBe("mode=blueprint&glow=1&blp=thinIce&seed=3");
    // at least one game has no gallery look, so the picture-less card is exercised
    expect(landing("en").some((game) => !game.image)).toBe(true);
  });

  it("answers one game or none: two games that both answer open neither", () => {
    const twins = [
      { names: ["Twin Peak"], id: "a" },
      { names: ["Twin Peaks"], id: "b" },
    ];
    expect(findLabGame(twins, "twin peak")).toBeNull();
    expect(findLabGame(twins, "twin peaks")?.id).toBe("b");
  });

  it("is wired where the plan puts it: the landing page builds the list on the server, the wall, the picker and the palette read it", () => {
    const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
    const page = read("src/app/[locale]/page.tsx");
    expect(page).toMatch(/labGamesOf\(messages\.Blueprints, locale === "en" \? undefined : enMessages\.Blueprints, labGalleryLooks\(GALLERY\)\)/);
    expect(page).toMatch(/<ModesOverview [^>]*labGames=\{labGames\}/);
    const wall = read("src/components/site/ModesOverview.tsx");
    expect(wall).not.toMatch(/useMessages\(\)/);
    expect(wall).toMatch(/data-lab-game=\{game\.id\}/);
    expect(wall).toMatch(/playOnArrivalClick\(e, href\)/);
    const picker = read("src/components/simulator/studio/ModePicker.tsx");
    expect(picker).toMatch(/labGamesOf\(/);
    expect(picker).toMatch(/labGames=\{labGames\}/);
    const palette = read("src/components/simulator/studio/CommandPalette.tsx");
    expect(palette).toMatch(/findLabGame\(/);
    expect(palette).toMatch(/jumpingballslive:select-mode/);
    expect(palette).toMatch(/rememberRecentMode\("blueprint", leaving\)/); // (S3 review: and the mode it leaves, as every pick)
  });
});
