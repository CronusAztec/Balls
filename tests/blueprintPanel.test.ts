import { describe, expect, it } from "vitest";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { BLUEPRINT_CATALOG_IDS, CHECK_HEAVY_STEP_COST, PlayabilityRun, catalogBlueprint, encodeBlueprint, isSummaryPhrase, paramUnit, paramValue, sanitizeBlueprint, summarizeBlueprint, type BlueprintCatalogId, type ParamUnit, type SummaryPhrase } from "@/lib/blueprint";
import BlueprintSection, { CHECK_SLICE_MS, blueprintParamDisplay, copyGameLink } from "@/components/simulator/sections/BlueprintSection";
import type { Translate } from "@/components/simulator/ControlPrimitives";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { LAB_BODY_PHRASES, labBodyWordsKey } from "@/lib/labBodies"; // --- lab-body-words ---
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- review fix (blueprint) --- Mode Lab's panel (components/simulator/sections/BlueprintSection.tsx) as a visitor meets it:
 * every slider says its unit in the page's number format, the check's progress, Copy link's outcome and the verdict are live
 * regions, Copy link says when it could not copy, and the check of a stranger's heavy game yields to the page within a seed.
 */

(globalThis as { React?: unknown }).React = React; // (vitest compiles .tsx with the classic JSX runtime)

type Messages = typeof en;
const LOCALES: Record<"en" | "pl" | "es", Messages> = { en, pl: pl as unknown as Messages, es: es as unknown as Messages };
type Locale = keyof typeof LOCALES;

/** A unit's message (Blueprint.unit.<unit>) in `locale`, with the number filled in. */
const unitText = (locale: Locale) => {
  const t = createTranslator({ locale, messages: LOCALES[locale] as never, namespace: "Blueprint.unit" as never }) as unknown as (key: string, values: Record<string, string>) => string;
  return (unit: Exclude<ParamUnit, "">, n: string) => t(unit, { n });
};

/** The panel rendered on the server for `settings`, in `locale`. */
const render = (patch: Partial<SimulatorSettings>, locale: Locale = "en") => {
  const t = createTranslator({ locale, messages: LOCALES[locale] as never, namespace: "Controls" as never }) as unknown as Translate;
  const settings = { ...defaultSettings("blueprint"), mode: "blueprint", ...patch } as SimulatorSettings;
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: LOCALES[locale], timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>,
      createElement(BlueprintSection, { t, search: "", matches: () => true, settings, update: () => {} }),
    ),
  );
};
/** The opening tag of the element that carries `data-testid`. */
const tag = (html: string, testId: string) => html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? "";

describe("blueprint panel: a slider says its unit", () => {
  it("reads each catalog slider's unit from the number it changes: seconds, degrees, degrees a second, px, px/s, px/s², or a count", () => {
    const units = Object.fromEntries(BLUEPRINT_CATALOG_IDS.map((id) => [id, catalogBlueprint(id).params.map((_, i) => paramUnit(catalogBlueprint(id), i))]));
    expect(units).toEqual({
      hatchery: ["", "", "pxPerSec"],
      ringBreaker: ["", "deg", "degPerSec"],
      conquer: ["", "s"],
      tierClimb: ["", "s", "pxPerSec2"],
      plinkoRace: ["deg", "degPerSec", ""],
      growEscape: ["px", "deg", "px"],
      // --- blueprint-catalog-c2 --- (Thin Ice's melt is a timer's seconds; Hot Potato's first fuse a variable's seconds, shown bare)
      thinIce: ["", "", "", "s"],
      hotPotato: [""],
      // --- blueprint-catalog-m3 --- (Last One In's balls a colour: a count; its gap: degrees)
      lastIn: ["", "deg"],
      // --- blueprint-catalog-m23 --- (Wake the Sleepers' crowd: a count; Bar Jump's rows of bricks: a count, and its tempo, shown bare)
      sleepers: [""],
      barJump: ["", ""],
    });
  });

  it("shows a value in the page's number format with its unit, in English, Polish and Spanish", () => {
    const shown = (id: BlueprintCatalogId, i: number, locale: Locale) => {
      const bp = catalogBlueprint(id);
      return blueprintParamDisplay(bp, i, paramValue(bp, i), locale, unitText(locale));
    };
    expect(["en", "pl", "es"].map((l) => shown("conquer", 1, l as Locale))).toEqual(["6 s", "6 s", "6 s"]);
    expect(shown("growEscape", 1, "en")).toMatch(/^\d+°$/);
    expect(shown("ringBreaker", 2, "es")).toMatch(/^\d+°\/s$/);
    expect(shown("hatchery", 2, "pl")).toMatch(/^\d+ px\/s$/);
    expect(shown("tierClimb", 2, "en")).toMatch(/^\d+ px\/s²$/);
    // a step under 1 keeps its decimals, written the locale's way; a count shows bare
    expect([shown("tierClimb", 1, "en"), shown("tierClimb", 1, "pl"), shown("tierClimb", 1, "es")]).toEqual(["0.08 s", "0,08 s", "0,08 s"]);
    expect(shown("growEscape", 0, "pl")).toMatch(/^\d,\d px$/);
    expect(shown("hatchery", 0, "en")).toMatch(/^\d+$/);
  });

  it("draws the playing game's sliders with their units on the page", () => {
    const html = render({ blPreset: "conquer" }, "pl");
    expect(html).toContain(pl.Blueprints.conquer.params.boost);
    expect(html).toMatch(/>6 s</);
    expect(render({ blPreset: "ringBreaker" }, "en")).toMatch(/>\d+°\/s</);
  });
});

// --- review fix (blueprint) --- a link's tiles.hp of 1e300 printed about 400 characters of digits that ran 2,000 px past the panel
describe("blueprint panel: How it plays says a stranger's huge numbers short and wraps within the panel", () => {
  it("says 1e300 as 1E300 in every language, and lets every line of the list break anywhere", () => {
    const code = encodeBlueprint(sanitizeBlueprint({ v: 1, meta: { name: "Huge" }, bodies: [{ id: "b", hp: 1e300 }], tiles: { rows: 2, cols: 6, hp: 1e300 }, spawners: [{ body: "b", speed: 300 }], finish: { timeoutSec: 30 } }).blueprint);
    for (const locale of ["en", "pl", "es"] as const) {
      const html = render({ blSpec: code }, locale);
      const how = html.slice(html.indexOf('data-testid="blueprint-how"'));
      expect(how, locale).toMatch(/<ul class="[^"]*\bwrap-anywhere\b[^"]*">/);
      expect(how, locale).toContain("1E300");
      expect(how.slice(0, how.indexOf("</ul>")), locale).not.toMatch(/\d[\d.,\s\u00a0\u202f]{12,}\d/);
    }
  });
});

// --- lab-var-words --- (round four, final review CM-1) Tier Climb's How it plays read 'licznik „quiet”' and 'el contador
// «quiet»': a counter the HUD does not show (quiet, melt, fuse, song) was called by its id in Polish and Spanish
describe("blueprint panel: How it plays calls every counter of a catalog game by a word of the page's language", () => {
  it("names a counter by its HUD label or the game's word for it, never by its id, in every game and language", () => {
    const offenders: string[] = [];
    let named = 0;
    for (const id of BLUEPRINT_CATALOG_IDS) {
      const bp = catalogBlueprint(id);
      for (const locale of ["en", "pl", "es"] as const) {
        const m = LOCALES[locale].Blueprints[id] as unknown as Record<string, unknown> & { vars?: Record<string, string> };
        const words = new Set([...bp.hud.map((_, i) => String(m[`hud${i}`])), ...Object.values(m.vars ?? {})]);
        const html = render({ blPreset: id }, locale);
        const how = html.slice(html.indexOf('data-testid="blueprint-how"'));
        for (const [, name] of how.slice(0, how.indexOf("</ul>")).matchAll(/[“„«]([^”»]+)[”»]/g)) {
          named++;
          if (!words.has(name)) offenders.push(`${locale} ${id}: “${name}”`);
        }
      }
    }
    expect(offenders).toEqual([]);
    expect(named).toBeGreaterThanOrEqual(30);
    // every word a game keeps for a counter names one of its variables that the HUD does not show
    for (const id of BLUEPRINT_CATALOG_IDS)
      for (const locale of ["en", "pl", "es"] as const) {
        const bp = catalogBlueprint(id);
        const vars = Object.keys((LOCALES[locale].Blueprints[id] as { vars?: Record<string, string> }).vars ?? {});
        expect([locale, id, vars.filter((v) => !bp.vars.some((x) => x.id === v) || bp.hud.some((h) => h.show === v))]).toEqual([locale, id, []]);
      }
    // the lines as a visitor reads them (the markup left out)
    const visible = (locale: Locale) => render({ blPreset: "tierClimb" }, locale).replace(/<[^>]+>/g, "");
    expect(visible("pl")).toContain("Co 1 s: licznik „sekundy bez połączenia” rośnie o 1");
    expect(visible("es")).toContain("el contador «segundos sin fusión» llega a 5");
    expect(visible("en")).toContain("Every 1 s: “seconds without a merge” goes up by 1");
  });
});

// --- lab-body-words --- (round four follow-ups, F) How it plays said a body of a catalog game by its id: "When a ball called
// sleeper touches a ball called red", "Gdy kulka sleeper trafi w kulkę red", "Cuando la bola sleeper toca la bola red" (8 of
// Wake the Sleepers' 11 lines, 4 of Hot Potato's 15). The panel now says the game's own words for it.
describe("blueprint panel: How it plays calls every body of a catalog game by the game's own words", () => {
  /** The lines of How it plays as a visitor reads them (the markup left out), for one catalog game. */
  const lines = (id: BlueprintCatalogId, locale: Locale) => {
    const html = render({ blPreset: id }, locale);
    const how = html.slice(html.indexOf('data-testid="blueprint-how"'));
    return [...how.slice(0, how.indexOf("</ul>")).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, li]) => li.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"));
  };

  it("has the words, in three languages, for every body a catalog game's summary says", () => {
    const missing: string[] = [];
    const said = new Set<string>();
    for (const id of BLUEPRINT_CATALOG_IDS) {
      const visit = (ph: SummaryPhrase) => {
        const phrase = Object.hasOwn(LAB_BODY_PHRASES, ph.key) ? LAB_BODY_PHRASES[ph.key] : undefined;
        if (phrase) said.add(`${id}.bodies.${String(ph.values?.[phrase.value])}.${phrase.form}`);
        for (const v of Object.values(ph.values ?? {})) if (isSummaryPhrase(v)) visit(v);
      };
      for (const line of summarizeBlueprint(catalogBlueprint(id))) [line.head, ...line.parts].forEach(visit);
    }
    for (const key of said)
      for (const locale of ["en", "pl", "es"] as const) {
        const [game, , body, form] = key.split(".");
        const words = (LOCALES[locale].Blueprints as unknown as Record<string, { bodies?: Record<string, Record<string, string>> }>)[game]?.bodies?.[body]?.[form];
        if (typeof words !== "string" || !words.trim()) missing.push(`${locale} Blueprints.${key}`);
      }
    expect(missing).toEqual([]);
    // (the two games that say a body today: the count pins that the walk above found them)
    expect([...said].sort()).toEqual([
      "hotPotato.bodies.blue.every",
      "hotPotato.bodies.spark.every",
      "hotPotato.bodies.spark.one",
      "sleepers.bodies.blue.every",
      "sleepers.bodies.blue.other",
      "sleepers.bodies.red.every",
      "sleepers.bodies.red.other",
      "sleepers.bodies.sleeper.count",
      "sleepers.bodies.sleeper.every",
      "sleepers.bodies.sleeper.one",
    ]);
    // and no game keeps words for a body, or a form, that its summary never says
    for (const id of BLUEPRINT_CATALOG_IDS)
      for (const locale of ["en", "pl", "es"] as const) {
        const bodies = (LOCALES[locale].Blueprints[id] as unknown as { bodies?: Record<string, Record<string, string>> }).bodies ?? {};
        const kept = Object.entries(bodies).flatMap(([body, forms]) => Object.keys(forms).map((form) => `${id}.bodies.${body}.${form}`));
        expect([locale, id, kept.filter((k) => !said.has(k))]).toEqual([locale, id, []]);
      }
  });

  it("labBodyWordsKey() gives the words' key for a body the game has words for, and nothing else", () => {
    const has = (key: string) => ["sleepers.bodies.sleeper.one", "sleepers.bodies.red.other", "sleepers.bodies.sleeper.count"].includes(key);
    // a known body in each form
    expect(labBodyWordsKey("sleepers", "whoBody", { body: "sleeper" }, has)).toBe("sleepers.bodies.sleeper.one");
    expect(labBodyWordsKey("sleepers", "when.ballHitBody", { who: "a sleeping ball", other: "red" }, has)).toBe("sleepers.bodies.red.other");
    expect(labBodyWordsKey("sleepers", "count.ballsOf", { body: "sleeper" }, has)).toBe("sleepers.bodies.sleeper.count");
    // a body without words, and a form the game has no words for: the phrase stays
    expect(labBodyWordsKey("sleepers", "whoBody", { body: "ghost" }, has)).toBeNull();
    expect(labBodyWordsKey("sleepers", "target.allOf", { body: "sleeper" }, has)).toBeNull();
    // a phrase outside the table, and one that only looks like a property of every object
    expect(labBodyWordsKey("sleepers", "target.all", { body: "sleeper" }, has)).toBeNull();
    expect(labBodyWordsKey("sleepers", "when.ballHit", { who: "sleeper", other: "red" }, () => true)).toBeNull();
    expect(labBodyWordsKey("sleepers", "constructor", { body: "sleeper" }, () => true)).toBeNull();
    // no game (a Blueprint of a link): its author's ids stay
    expect(labBodyWordsKey("", "whoBody", { body: "sleeper" }, () => true)).toBeNull();
    expect(labBodyWordsKey(null, "whoBody", { body: "sleeper" }, () => true)).toBeNull();
    expect(labBodyWordsKey(undefined, "whoBody", { body: "sleeper" }, () => true)).toBeNull();
    // a body that is no id (a number, a phrase, a dotted path into another message): never a key
    expect(labBodyWordsKey("sleepers", "whoBody", { body: 3 }, () => true)).toBeNull();
    expect(labBodyWordsKey("sleepers", "whoBody", {}, () => true)).toBeNull();
    expect(labBodyWordsKey("sleepers", "whoBody", { body: "sleeper.one" }, () => true)).toBeNull();
    expect(labBodyWordsKey("sleepers", "whoBody", { body: "" }, () => true)).toBeNull();
    // the table is the four phrases of the summary that say a body, each with the value that holds it
    expect(LAB_BODY_PHRASES).toEqual({
      whoBody: { value: "body", form: "one" },
      "when.ballHitBody": { value: "other", form: "other" },
      "target.allOf": { value: "body", form: "every" },
      "count.ballsOf": { value: "body", form: "count" },
    });
  });

  it("says Wake the Sleepers and Hot Potato in words, never a body's id, in every language", () => {
    const expected: Record<Locale, { sleepers: string[]; hotPotato: string[] }> = {
      en: {
        sleepers: [
          "When a sleeping ball touches a red ball, 18% of the time: 1 new ball appears at the ball, the ball disappears, “red” goes up by 1",
          "When a sleeping ball touches a blue ball: a note plays",
          "Every 0.25 s: every sleeping ball slows down",
          "Every 0.25 s: every red ball speeds up",
          "End: when the count of sleeping balls drops to 0, or after 60 s, the team with the most balls wins",
        ],
        hotPotato: ["At the start: the blue ball changes team, 1 new ball appears on the left", "When the spark touches another ball: “fuse” changes", "Every 0.25 s: the spark speeds up"],
      },
      pl: {
        sleepers: [
          "Gdy śpiąca kulka trafi w czerwoną kulkę, w 18% przypadków: pojawia się 1 nowa kulka przy kulce, kulka znika, licznik „czerwone” rośnie o 1",
          "Gdy śpiąca kulka trafi w niebieską kulkę: gra nuta",
          "Co 0,25 s: każda śpiąca kulka zwalnia",
          "Co 0,25 s: każda czerwona kulka przyspiesza",
          "Koniec: gdy liczba śpiących kulek spadnie do 0, albo po 60 s, wygrywa drużyna z największą liczbą kulek",
        ],
        hotPotato: ["Na starcie: niebieska kulka zmienia drużynę, pojawia się 1 nowa kulka po lewej", "Gdy iskra trafi w inną kulkę: licznik „lont” się zmienia", "Co 0,25 s: iskra przyspiesza"],
      },
      es: {
        sleepers: [
          "Cuando una bola dormida toca una bola roja, el 18% de las veces: aparece 1 bola nueva junto a la bola, la bola desaparece, el contador «rojas» sube 1",
          "Cuando una bola dormida toca una bola azul: suena una nota",
          "Cada 0,25 s: cada bola dormida frena",
          "Cada 0,25 s: cada bola roja acelera",
          "Final: cuando el número de bolas dormidas baja a 0, o a los 60 s, gana el equipo con más bolas",
        ],
        hotPotato: ["Al empezar: la bola azul cambia de equipo, aparece 1 bola nueva a la izquierda", "Cuando la chispa toca otra bola: el contador «mecha» cambia", "Cada 0,25 s: la chispa acelera"],
      },
    };
    const ID_SAID = ["a ball called", "kulka sleeper", "bola sleeper", "kulka spark", "bola spark", "kulkę red", "bola red", "kulkę blue", "bola blue"];
    for (const locale of ["en", "pl", "es"] as const)
      for (const id of ["sleepers", "hotPotato"] as const) {
        const got = lines(id, locale);
        expect([locale, id, got.length]).toEqual([locale, id, id === "sleepers" ? 11 : 15]);
        for (const line of expected[locale][id]) expect(got).toContain(line);
        expect([locale, id, got.filter((line) => ID_SAID.some((bad) => line.includes(bad)))]).toEqual([locale, id, []]);
        // outside a counter's quoted word, no Polish or Spanish line holds a body's id as a word of its own (in English
        // "the spark" and "a red ball" are the words themselves: there the id shows as "a ball called …", checked above)
        const bare = locale === "en" ? [] : got.filter((line) => /(^|[^\p{L}])(sleeper|spark|red|blue)([^\p{L}]|$)/u.test(line.replace(/[“„«][^”»]+[”»]/g, "")));
        expect([locale, id, bare]).toEqual([locale, id, []]);
      }
  });

  it("leaves a body of a link's game, and a game without words, as the summary says it", () => {
    // the same game from a link: no catalog game, so its author's ids stay (the words are the catalog's, not a stranger's)
    const html = render({ blSpec: encodeBlueprint(catalogBlueprint("sleepers")), blPreset: "sleepers" }, "en");
    expect(tag(html, "blueprint")).toContain('data-blueprint-link="1"');
    expect(html.replace(/<[^>]+>/g, "")).toContain("When a ball called sleeper touches a ball called red");
    // a catalog game that names no body reads as before
    expect(lines("barJump", "en").some((line) => line.includes("called"))).toBe(false);
  });
});

describe("blueprint panel: the check, Copy link and the verdict speak to a screen reader", () => {
  it("has a live region for the check's progress, for Copy link's outcome and for the verdict, in every language", () => {
    for (const locale of ["en", "pl", "es"] as const) {
      const html = render({ blPreset: "hatchery" }, locale);
      for (const id of ["blueprint-check-progress", "blueprint-copy-status", "blueprint-verdict-status"]) {
        const el = tag(html, id);
        expect([locale, id, el.includes('role="status"') && el.includes('aria-live="polite"')]).toEqual([locale, id, true]);
      }
      // the check's button starts the check (and, while it runs, stops it): it is never disabled
      expect(tag(html, "blueprint-check")).not.toMatch(/\sdisabled/);
      expect(html).toContain(LOCALES[locale].Controls.blCheck);
    }
    for (const locale of ["en", "pl", "es"] as const) {
      const c = LOCALES[locale].Controls as Record<string, string>;
      for (const key of ["blCheckStop", "blCopied", "blCopyFailed", "blLinkField"]) expect([locale, key, (c[key] ?? "").length > 3]).toEqual([locale, key, true]);
    }
  });

  it("says Copy link failed – no clipboard, or one that refuses – instead of doing nothing", async () => {
    const written: string[] = [];
    expect(await copyGameLink("https://x/a", { writeText: async (s: string) => void written.push(s) })).toBe("copied");
    expect(written).toEqual(["https://x/a"]);
    expect(await copyGameLink("https://x/a", undefined)).toBe("failed");
    expect(await copyGameLink("https://x/a", null)).toBe("failed");
    expect(await copyGameLink("https://x/a", {} as never)).toBe("failed");
    expect(await copyGameLink("https://x/a", { writeText: () => Promise.reject(new DOMException("blocked", "NotAllowedError")) })).toBe("failed");
    expect(
      await copyGameLink("https://x/a", {
        writeText: () => {
          throw new Error("sync");
        },
      }),
    ).toBe("failed");
  });
});

describe("blueprint panel: the check of a stranger's heavy game never freezes the tab", () => {
  // the review's game: six spawners of 8 balls every 0.2 s up to 400, radius 5, a finish it never reaches in 180 s – well
  // inside every ceiling, its code 809 characters – once at speed 300 and once at 3,000
  const heavy = (speed: number) =>
    sanitizeBlueprint({
      v: 1,
      meta: { name: "Heavy" },
      bodies: [{ id: "b", radius: 5 }],
      spawners: Array.from({ length: 6 }, () => ({ body: "b", count: 8, everySec: 0.2, maxTotal: 400, speed, at: "random" })),
      sound: { voices: { ballHit: "hit" } },
      finish: { timeoutSec: 180, any: [{ when: "escaped", atLeast: 1 }] },
    }).blueprint;

  it("stops each slice on the clock within a seed: a 4 ms slice plays at most 4 steps, so a seed takes many slices", () => {
    let clock = 0;
    const now = () => (clock += 1);
    const run = new PlayabilityRun(heavy(300), [1]);
    let slices = 0;
    while (slices < 200 && !run.slice(4, now)) slices++;
    // 200 slices of at most 4 steps are at most 800 of the seed's 10,800 steps: still on the first seed
    expect([slices, run.seedsDone, run.done]).toEqual([200, 0, null]);
  });

  // --- review fix (blueprint) --- on a clock that runs on the check's own work (RunStats.cost; CHECK_HEAVY_STEP_COST's measure,
  // 60,000 units about 2 ms of a step), not on performance.now(): a slice's length is the same on every machine and under
  // any load, and each speed is a test of its own that plays a fixed amount of work – until its crowd of 400 has been full
  // for a second (after about 100 steps at 300 px/s, 360 at 3,000)
  const FULL_AFTER: Record<number, number> = { 300: 100, 3000: 360 };
  for (const speed of [300, 3000]) {
    it(`keeps every slice of the panel's check short while the crowd fills the arena (${speed} px/s), on a clock of the check's own work`, () => {
      const run = new PlayabilityRun(heavy(speed));
      const now = () => (run.work * 2) / CHECK_HEAVY_STEP_COST;
      let worst = 0;
      for (let i = 0; i < 150 && !run.done && run.steps < FULL_AFTER[speed] + 60; i++) {
        const t0 = now();
        run.slice(CHECK_SLICE_MS, now);
        worst = Math.max(worst, now() - t0);
      }
      expect(run.steps).toBeGreaterThanOrEqual(FULL_AFTER[speed] + 60);
      expect([speed, worst < 100]).toEqual([speed, true]);
      // a slice ends within one step of its budget, and no step of the full crowd costs a frame
      expect([speed, worst < CHECK_SLICE_MS + 1000 / 60]).toEqual([speed, true]);
    });
  }
});
