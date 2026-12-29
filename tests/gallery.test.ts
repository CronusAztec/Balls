import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { GALLERY, GALLERY_COUNT, HOME_START_MODES, START_LOOK_MODES, galleryHref, startLookHref } from "@/content/gallery";
import { routing } from "@/i18n/routing";
import { MODE_IDS } from "@/lib/physics/types";
import { modesOnShelf, shelfOf } from "@/lib/siteDesign";
import { HERO_MOMENTS, cardQuery } from "@/lib/thumbnails/heroMoments"; // --- plate-redesign --- // --- gallery-every-mode ---
import { parseSeed } from "@/lib/recording/batch";
import { settingsFromSearchParams, settingsToSearchParams } from "@/lib/settings";
import { simulate } from "@/lib/agentKit/simulate"; // --- gallery-in-clip ---
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/** The query without its seed – what settingsToSearchParams() writes. */
function settingsPart(query: string): URLSearchParams {
  const params = new URLSearchParams(query);
  params.delete("seed");
  return params;
}

describe("preset gallery (src/content/gallery.ts)", () => {
  it("holds at least a dozen presets with unique kebab-case ids", () => {
    expect(GALLERY.length).toBeGreaterThanOrEqual(12);
    const ids = GALLERY.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("spans many modes", () => {
    const modes = new Set(GALLERY.map((p) => p.mode));
    expect(modes.size).toBeGreaterThanOrEqual(12);
    for (const mode of modes) expect(MODE_IDS).toContain(mode);
  });

  it("stores every preset as the simulator's own canonical share query plus a pinned seed", () => {
    for (const preset of GALLERY) {
      const params = new URLSearchParams(preset.query);
      expect(params.get("mode"), preset.id).toBe(preset.mode);
      expect(parseSeed(params.get("seed")), preset.id).not.toBeNull();
      const settings = settingsPart(preset.query);
      // canonical: every parameter is one the simulator reads, in range and not a default (else it would be dropped here)
      expect(settingsToSearchParams(settingsFromSearchParams(settings)).toString(), preset.id).toBe(settings.toString());
    }
  });

  // --- gallery-every-mode --- (Lane E, E2) a finished look for every mode, Mode Lab's games included
  // --- lab-looks --- (round three M3.3) and four more of them: Ring Breaker, Colour Conquest, Peg Race and Last One In
  // --- blueprint-catalog-m23 --- (round four M2.3) and the two new games: Wake the Sleepers and Bar Jump
  it("holds a preset for every mode, and eight of Mode Lab's games", () => {
    for (const mode of MODE_IDS) expect(GALLERY.some((p) => p.mode === mode), mode).toBe(true);
    const lab = GALLERY.filter((p) => p.mode === "blueprint").map((p) => new URLSearchParams(p.query).get("blp"));
    expect(lab).toEqual(expect.arrayContaining(["thinIce", "hotPotato", "ringBreaker", "conquer", "plinkoRace", "lastIn", "sleepers", "barJump"]));
  });

  // --- home-looks --- the landing page's row under the hero
  // --- plate-redesign --- six start looks now, of six families, and none of the hero's own four modes
  it("puts four to six start looks of different shelves on the landing page, each a look of the gallery", () => {
    const home = HOME_START_MODES;
    expect(home.filter((mode) => START_LOOK_MODES.includes(mode))).toEqual([...HOME_START_MODES]);
    expect(home.length).toBeGreaterThanOrEqual(4);
    expect(home.length).toBeLessThanOrEqual(6);
    expect(new Set(home.map((mode) => shelfOf(mode))).size).toBe(home.length);
    for (const hero of ["classic", "multiply", "drop", "grow"]) expect(home).not.toContain(hero);
  });

  // --- plate-redesign --- the gallery leads with a start look for every mode, in the house look
  it("leads with one start look for every mode, in the wall's order, and counts it with the saved looks", () => {
    expect([...START_LOOK_MODES].sort()).toEqual([...MODE_IDS].sort());
    expect(START_LOOK_MODES).toEqual(modesOnShelf("all"));
    expect(GALLERY_COUNT).toBe(MODE_IDS.length + GALLERY.length);
    for (const mode of START_LOOK_MODES) {
      const params = new URLSearchParams(startLookHref(mode).slice("/simulator?".length));
      expect(params.getAll("seed"), mode).toEqual([String(HERO_MOMENTS[mode].seed)]);
      params.delete("seed");
      expect(params.toString(), mode).toBe(new URLSearchParams(cardQuery(mode).replace(/&seed=\d+/, "")).toString());
      expect(settingsFromSearchParams(params).themeId, mode).toBe("plate");
      expect(fs.existsSync(path.join(process.cwd(), "public", "modes", `${mode}.webp`)), mode).toBe(true);
    }
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/[locale]/gallery/page.tsx"), "utf8");
    expect(page.indexOf("{START_LOOK_MODES.map(")).toBeGreaterThan(0);
    expect(page.indexOf("{START_LOOK_MODES.map(")).toBeLessThan(page.indexOf("{GALLERY.map("));
  });

  it("links to the simulator with the preset applied", () => {
    const preset = GALLERY[0];
    expect(galleryHref(preset)).toBe(`/simulator?${preset.query}`);
    const url = new URL(galleryHref(preset), "https://example.com/en/");
    expect(settingsFromSearchParams(url.searchParams).mode).toBe(preset.mode);
  });

  it("names and describes every preset in every language", () => {
    for (const preset of GALLERY) {
      for (const locale of routing.locales) {
        expect(preset.name[locale]?.trim().length, `${preset.id} ${locale}`).toBeGreaterThan(2);
        expect(preset.description[locale]?.trim().length, `${preset.id} ${locale}`).toBeGreaterThan(40);
      }
      expect(preset.description.pl).not.toBe(preset.description.en);
      expect(preset.description.es).not.toBe(preset.description.en);
    }
  });

  // --- gallery-in-clip --- (round two A6) the looks whose runs went past their clip (final review R10 and site-missed-8: Paint the
  // Circle's counter reached 100 % at 60.5 s, Neon Escape, Rainbow String Art and Matrix Growth never ended) end inside it: the
  // pinned seed is over by 27 s, so the end card's 2 s fit a 30 s clip, (A-g5 review) in a laptop's world (800 × 450, the world of
  // the pictures) and in a phone's (450 × 450)
  // --- looks-in-clip --- (round three M1.1) and three more: Neon Web (its pinned seed ran 39.6 s of a 30 s clip), Sunset Keep-Up
  // (89 of 200 fresh seeds past 30 s) and Four in the Maze (105 of 200)
  // --- lab-looks --- (round three M3.3) and the four new Mode Lab looks. Node is not the page for every lab game (on seeds 1–60
  // Colour Conquest plays another run on about half, Last One In on about two in five), so Colour Conquest's and Last One In's seeds
  // were also measured in Chromium, where the page and the pictures play them: the same run up to its result in both, in both worlds
  // --- blueprint-catalog-m23 --- (round four M2.3) and the two new Mode Lab looks, box games Node and Chromium play alike (measured)
  it("ends the runs of the looks that used to run past their clip inside it", { timeout: 120_000 }, () => {
    const ENDS_BY_27: readonly string[] = ["neon-escape", "galaxy-pendulum", "sunset-shatter", "string-art", "rainbow-paint", "grand-prix", "matrix-grow", "neon-vortex", "countdown-squares", "squishy-orbs", "aurora-portals", "web-dominion", "sunset-keep-up", "red-maze-race" /* --- looks-in-clip --- */, "ring-breaker", "colour-conquest", "peg-race", "last-one-in" /* --- lab-looks --- */, "wake-the-sleepers", "bar-jump" /* --- blueprint-catalog-m23 --- */];
    for (const world of [{ width: 800, height: 450 }, { width: 450, height: 450 }]) {
      for (const id of ENDS_BY_27) {
        const preset = GALLERY.find((p) => p.id === id)!;
        const params = new URLSearchParams(preset.query);
        const seed = parseSeed(params.get("seed"))!;
        params.delete("seed");
        const run = simulate({ settings: settingsFromSearchParams(params), seed, seconds: 30, world });
        expect([id, world.width, run.finished, (run.finishSec ?? Infinity) <= 27]).toEqual([id, world.width, true, true]);
        expect(preset.previewAt, `${id} ${world.width}`).toBeLessThan(run.finishSec!);
      }
    }
    // (A-g5 review) Aurora Galaxy Wave plays the page's 24 s cycle, written out (1.17.0's link keeps its 60 s: tests/clipPacing.test.ts)
    const pendulum = settingsFromSearchParams(new URLSearchParams(GALLERY.find((p) => p.id === "galaxy-pendulum")!.query));
    expect([pendulum.pwCycleSeconds, pendulum.pwBaseOscillations]).toEqual([24, 20]);
  });

  // --- looks-in-clip --- (round three M1.1) a fresh seed of the four re-paced looks ends inside the clip too (the look's chip in the
  // studio, New run), measured on seeds 1–200 in both worlds: Neon Escape at ball speed 650 195 and 197 by 27 s, none past 30 s
  // (at 500: 159 and 162, 16 and 14 past 30 s); Neon Web every run by its clip limit of 25 s (without it: 73 past 30 s); Sunset
  // Keep-Up every run by 23.9 s (without its goal: 89 past 30 s); Four in the Maze every run by 27.5 s, its limit and the end hold
  // (the 60 s limit: 105 past 30 s). Here seeds 1–12 in both worlds
  it("ends fresh seeds of the looks re-paced in round three inside the clip", { timeout: 120_000 }, () => {
    const OVER_BY: Record<string, number> = { "neon-escape": 27, "web-dominion": 25, "sunset-keep-up": 24, "red-maze-race": 27.5 };
    for (const world of [{ width: 800, height: 450 }, { width: 450, height: 450 }]) {
      for (const [id, by] of Object.entries(OVER_BY)) {
        const settings = settingsFromSearchParams(settingsPart(GALLERY.find((p) => p.id === id)!.query));
        for (let seed = 1; seed <= 12; seed++) {
          const run = simulate({ settings, seed, seconds: 30, world });
          expect([id, world.width, seed, run.finished, (run.finishSec ?? Infinity) <= by]).toEqual([id, world.width, seed, true, true]);
        }
      }
    }
    // the looks' runs are the ones named here: Neon Web the start look's clip limit and steady verdict, Keep-Up a goal of 15
    // catches on the link base's skill, the Maze the clip limit of 25 s with every ball out
    const read = (id: string) => settingsFromSearchParams(settingsPart(GALLERY.find((p) => p.id === id)!.query));
    expect([read("neon-escape").ballSpeed, read("neon-escape").wallCount, read("neon-escape").gapSize]).toEqual([650, 8, 1]);
    expect([read("web-dominion").sbStyle, read("web-dominion").sbDuration, read("web-dominion").sbSteady]).toEqual(["neon", 25, true]);
    expect([read("sunset-keep-up").pdGoal, read("sunset-keep-up").pdSpin, read("sunset-keep-up").pdSkill]).toEqual([15, 1, 0.7]);
    expect([read("red-maze-race").mzDuration, read("red-maze-race").mzFirstOut, read("red-maze-race").mzBalls, read("red-maze-race").mzCols]).toEqual([25, false, 4, 12]);
  });

  it("has a preview image for every preset, taken inside the run", () => {
    for (const preset of GALLERY) {
      const file = path.join(process.cwd(), "public", "gallery", `${preset.id}.webp`);
      expect(fs.existsSync(file), `public/gallery/${preset.id}.webp – run GALLERY=${preset.id} npm run previews`).toBe(true);
      const bytes = fs.readFileSync(file);
      expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
      expect(preset.previewAt).toBeGreaterThan(0);
      expect(preset.previewAt).toBeLessThanOrEqual(60);
    }
  });
});

describe("daily challenge and gallery copy", () => {
  const keysOf = (o: unknown, prefix = ""): string[] =>
    o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v && typeof v === "object" ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`])) : [];

  it("has the same Daily and Gallery keys in English, Polish and Spanish", () => {
    for (const ns of ["Daily", "Gallery"] as const) {
      const base = keysOf(en[ns]).sort();
      expect(base.length).toBeGreaterThan(5);
      expect(keysOf(pl[ns]).sort()).toEqual(base);
      expect(keysOf(es[ns]).sort()).toEqual(base);
    }
  });
});
