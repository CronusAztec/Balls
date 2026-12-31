import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { HOUSE_MODES } from "@/lib/clipLook";
import { loopHudHouseLine, loopHudHouseWords } from "@/lib/loop/hud";
import { LOOP_HUD_TEXT_MAX } from "@/lib/loop/loopSettings";
import { stageHp } from "@/lib/physics/modes/glass"; // --- second-opening ---
import { MODE_IDS } from "@/lib/physics/types";
import { startSettings } from "@/lib/studioLooks"; // --- second-opening ---
import { houseCount, houseCountRoom } from "@/components/simulator/houseEvents";
import { HEAD, beginHead, counterReserve, emptyHead, endHead, handCounter, handHook, handVerdict, headLayout, headPlace, type HeadContent, type HeadCounter } from "@/lib/recording/headBlock";
import { HOOK_LINE_MAX as LINE_MAX, hookFaces as faces } from "./houseHookFit"; // (the one measurer of a hook's fit, shared with the music and the loop modes' tests)

/*
 * --- plate-redesign --- The default hooks (the build's decision 12): the namespace `ClipHooks`, one message per mode id.
 * In the house look, with the Loop HUD on and no title typed, the head block's hook is the mode's message; a typed title
 * wins; a mode without a message shows no hook; the other looks keep their loop words.
 *
 * Every mode drawn in the house look (lib/clipLook.ts HOUSE_MODES) has its hook in en, pl and es, and each fits the head
 * block: one line at 112 px or two at 96 px beside the mode's own counter, at most 22 characters a line.
 *
 * A lane that adds a mode to HOUSE_MODES adds its hook to the three message files and its counter to COUNTERS below.
 *
 * --- second-opening --- The namespace `ClipHooksAlt` holds each mode's second opening line, for a clip of the same run with
 * another line over it (typed into the Loop HUD's title, `loopHudTitle`). It says the rule or the stake, never the outcome, and
 * it is another kind of line than the first. A new mode adds its own there too.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const LOCALES = ["en", "pl", "es"] as const;
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, JSON.parse(read(`messages/${locale}.json`)) as Record<string, Record<string, string>>]));

/**
 * The widest counter each mode shows beside its hook while it runs: the numeral at its widest (`counterReserve()` keeps
 * that room), the unit, and the label's message in the `Simulator` namespace (or, written `Namespace.key`, in the mode's own; none for a counter that shows no label).
 */
const COUNTERS: Record<string, { value: string; unit: string; label: string; swatch?: boolean }> = {
  classic: { value: "00", unit: "/ 00", label: "canvasRingsLeft" },
  accumulation: { value: "000", unit: "", label: "canvasFrozenLabel" },
  multiply: { value: "000", unit: "/ 200", label: "canvasBalls" },
  target: { value: "00", unit: "", label: "canvasHitNext" },
  shatter: { value: "00", unit: "/ 00", label: "canvasRingsLeft" },
  colorMatch: { value: "00", unit: "/ 00", label: "canvasSegmentsLeft" },
  grow: { value: "100", unit: "%", label: "canvasGrowShare" },
  lines: { value: "000", unit: "/ 000", label: "canvasStringsLabel" },
  paint: { value: "100", unit: "%", label: "canvasPainted" },
  portal: { value: "000", unit: "", label: "canvasPortalTeleports" },
  powerLayers: { value: "000", unit: "/ 400", label: "canvasPlLayersLabel" },
  multipliers: { value: "0000", unit: "", label: "canvasMpHome" },
  colourSort: { value: "000", unit: "/ 000", label: "ColourSort.canvasSortedLabel" },
  conveyor: { value: "00", unit: "/ 00", label: "Conveyor.canvasOutWord" },
  drop: { value: "00", unit: "/ 00", label: "canvasHouseDropSettled" },
  beatDrop: { value: "000", unit: "/ 000", label: "canvasHouseOnBeat" },
  beatMachine: { value: "000", unit: "/ 000", label: "canvasHouseNotes" },
  songRing: { value: "00", unit: "/ 00", label: "canvasHouseNotes" },
  vortex: { value: "000", unit: "/ 000", label: "canvasHouseSwallowed" },
  pendulum: { value: "00.0", unit: "s", label: "canvasHouseUntilLine" }, // (the seconds to the pattern closing)
  polyrhythm: { value: "00.0", unit: "s", label: "canvasHouseUntilLine" },
  doublePendulum: { value: "0,000", unit: "", label: "canvasHouseDpPlucks" },
  orbGrid: { value: "00,000", unit: "", label: "canvasHouseOrbs" },
  starChords: { value: "0", unit: "/ 0", label: "canvasHouseStarsClosing" },
  hoops: { value: "00", unit: "/ 00", label: "canvasHouseHoopsUp" },
  ellipseFoci: { value: "000", unit: "", label: "canvasHouseEfMeetings" },
  battle: { value: "00", unit: "/ 00", label: "canvasHouseSideLeft" },
  territory: { value: "000", unit: "%", label: "canvasHouseSideLeads", swatch: true },
  stringBattle: { value: "00", unit: "", label: "canvasHouseSbThreads", swatch: true },
  landClaim: { value: "000", unit: "%", label: "canvasHouseSideLeads", swatch: true },
  ctf: { value: "00 : 00", unit: "", label: "ArenaGames.canvasFirstTo" }, // (the score of two under "first to [n]")
  maze: { value: "000", unit: "", label: "Maze.canvasToExit", swatch: true }, // (the leader's passages left, its square before the label)
  race: { value: "100", unit: "%", label: "canvasRaceLeads", swatch: true }, // (a one-lap race's share of the way: wider than "lap" over 00 / 00)
  paddle: { value: "000", unit: "/ 000", label: "JdmRhythm.canvasCatches" },
  journey: { value: "00", unit: "/ 00", label: "Journey.stage_multipliers" }, // (the longest of the stages' names)
  blueprint: { value: "00000", unit: "", label: "" }, // (a game's first HUD counter: its label is that game's, `Blueprints.<id>.hud0`, pinned in tests/houseSpecial.test.ts)
  runner: { value: "00", unit: "/ 00", label: "JdmRhythm.canvasOnBeat" },
  fightLeague: { value: "000:000", unit: "", label: "FightLeague.canvasHouseHealth" }, // (a duel at full health; two figures a side are set wider, as Capture the Flag's score)
  mergeRing: { value: "00", unit: "/ 00", label: "MergeRing.canvasTopTier" },
  perfectFit: { value: "000", unit: "", label: "PerfectFit.canvasLinesLabel" }, // (the Tetris well's lines, the wider of its two: the rectangles show 00 / 12 over "pieces in")
  glass: { value: "000", unit: "", label: "canvasGlassPanes" },
  spiralGlass: { value: "000", unit: "/ 000", label: "SpiralGlass.canvasTilesLeft" },
  bullseye: { value: "000", unit: "", label: "Bullseye.canvasPoints" },
  brickRebuild: { value: "000", unit: "/ 900", label: "BrickRebuild.canvasBricksLabel" },
  box: { value: "00", unit: "", label: "canvasBoxLeft" },
  collide: { value: "00,000", unit: "", label: "canvasCollideCount" }, // (the collisions, the wider of its two and five digits by the switch: the pour shows 000 / 300 over "orbs left")
  illusion: { value: "00", unit: "/ 00", label: "canvasIllusionLinesLabel" }, // (the staged build's balls joined, "00 / 00" over "balls"; its result's label is the wider: "straight lines". The nested circles count collisions, the hidden picture its painted share)
  waveTank: { value: "00", unit: "", label: "WaveTank.canvasSourcesLabel" }, // (the section's gaps, or its point sources: the wider label of the two)
  sandPlate: { value: "00", unit: "/ 00", label: "canvasHouseNotes" },
  drawingMachine: { value: "00.0", unit: "", label: "DrawingMachine.canvasYear" }, // (the orbits' year: the message holds the label with the numeral's placeholder, so it is measured wider than drawn; the harmonograph shows no counter)
};

const g = headPlace(1080, 1920).geometry;

describe("the default hooks (ClipHooks)", () => {
  it("has one message per mode of the house look, in en, pl and es, and none for anything that is no mode", () => {
    for (const locale of LOCALES) {
      const hooks = messages[locale].ClipHooks;
      expect(hooks, locale).toBeTruthy();
      for (const mode of HOUSE_MODES) expect(typeof hooks[mode] === "string" && hooks[mode].trim().length > 0, `${locale} ClipHooks.${mode}`).toBe(true);
      for (const key of Object.keys(hooks)) expect((MODE_IDS as readonly string[]).includes(key), `${locale} ClipHooks.${key} is a mode id`).toBe(true);
      expect(Object.keys(hooks)).toEqual(Object.keys(messages.en.ClipHooks));
    }
  });

  it("is a question or a claim in sentence case: no exclamation mark, no capitals for emphasis, no dash, nothing the loop HUD would cut", () => {
    for (const locale of LOCALES) {
      for (const [mode, hook] of Object.entries(messages[locale].ClipHooks)) {
        const at = `${locale} ClipHooks.${mode}: ${hook}`;
        expect(hook, at).not.toMatch(/[!¡;()–—]| - /u);
        expect(hook.length, at).toBeLessThanOrEqual(LOOP_HUD_TEXT_MAX);
        expect(hook, at).toBe(hook.trim().replace(/\s+/g, " "));
        const first = /\p{L}/u.exec(hook)![0];
        expect(first, at).toBe(first.toLocaleUpperCase(locale));
        for (const word of hook.split(" ")) expect(word.length > 1 && /\p{L}/u.test(word) && word === word.toLocaleUpperCase(locale), `${at} (${word})`).toBe(false);
        expect(hook, at).not.toMatch(/\{|\[/); // (no arguments: the canvas draws the message as it is)
      }
    }
  });

  it("fits the head block beside the mode's counter: one line, or two at 96 px, at most 22 characters a line, nothing cut", () => {
    for (const mode of HOUSE_MODES) expect(COUNTERS[mode], `tests/clipHooks.test.ts COUNTERS needs the counter of "${mode}"`).toBeTruthy();
    for (const locale of LOCALES) {
      for (const mode of HOUSE_MODES) {
        const hook = messages[locale].ClipHooks[mode];
        const row = COUNTERS[mode];
        const [space, key] = row.label.includes(".") ? row.label.split(".") : ["Simulator", row.label];
        const label = row.label ? messages[locale][space][key] : ""; // (a counter may stand without a label: the seconds of the loop modes)
        expect(typeof label, `${locale} ${space}.${key}`).toBe("string");
        const counter: HeadCounter = { value: row.value, unit: row.unit, label, swatch: row.swatch ? "#ffffff" : undefined }; // (a side's square before the label takes room too)
        const head: HeadContent = { hook, sub: "", counter, reserve: counterReserve(counter), note: "", verdict: null };
        const lay = headLayout(faces(), head, g);
        const at = `${locale} ClipHooks.${mode}: ${hook} -> ${JSON.stringify(lay.lines)} at ${lay.size}`;
        expect(lay.lines.length, at).toBeGreaterThanOrEqual(1);
        expect(lay.lines.length, at).toBeLessThanOrEqual(2);
        expect(lay.size, at).toBeGreaterThanOrEqual(HEAD.hookTwo);
        expect(lay.lines.join(" "), at).toBe(hook);
        for (const line of lay.lines) expect(line.length, at).toBeLessThanOrEqual(LINE_MAX);
        expect(lay.leftWidth, at).toBeGreaterThan(0.5 * (g.x1 - g.x0)); // (the counter leaves the hook more than half the block)
      }
    }
  });
});

describe("the break of a question on two lines", () => {
  /** The lines a hook gets in the real faces beside a mode's counter at 1080 by 1920. */
  const linesOf = (hook: string, mode: string, locale: (typeof LOCALES)[number]) => {
    const row = COUNTERS[mode];
    const [space, key] = row.label.includes(".") ? row.label.split(".") : ["Simulator", row.label];
    const counter: HeadCounter = { value: row.value, unit: row.unit, label: row.label ? messages[locale][space][key] : "", swatch: row.swatch ? "#ffffff" : undefined };
    return headLayout(faces(), { hook, sub: "", counter, reserve: counterReserve(counter), note: "", verdict: null }, g).lines;
  };

  it("never leaves an article or a short preposition at the end of the first line, in any of the fifty hooks", () => {
    const LEADS_ON = /\s(?:a|an|the|to|of|at|and|or|el|la|los|las|un|una|al|del|de|en|y|o|w|z|i|u|na|do|po|ze|we|za|od|pod|dla)$/iu;
    for (const locale of LOCALES) {
      for (const mode of HOUSE_MODES) {
        const lines = linesOf(messages[locale].ClipHooks[mode], mode, locale);
        if (locale === "es" && lines[0] === "Cada una") continue; // ("each one": the pronoun, a line of its own sense)
        if (lines.length > 1) expect(lines[0], `${locale} ClipHooks.${mode}: ${lines.join(" / ")}`).not.toMatch(LEADS_ON);
      }
    }
    expect(linesOf("Who holds the last thread?", "stringBattle", "en")).toEqual(["Who holds", "the last thread?"]);
    expect(linesOf("¿Mantendrá la pelota arriba?", "paddle", "es")).toEqual(["¿Mantendrá", "la pelota arriba?"]);
    expect(linesOf("¿Llegan todas al mismo punto?", "ellipseFoci", "es")).toEqual(["¿Llegan todas", "al mismo punto?"]);
    // (a planned clip's hook of two sentences: the number that opens the second goes with its noun)
    expect(linesOf("8 teams. 1 champion.", "fightLeague", "en")).toEqual(["8 teams.", "1 champion."]);
  });

  it("never opens the second line with a Polish \"się\": it stays with its verb", () => {
    for (const mode of HOUSE_MODES) expect(linesOf(messages.pl.ClipHooks[mode], mode, "pl")[1] ?? "", mode).not.toMatch(/^się\s(?!\S*ć(?!\p{L}))/u);
    expect(linesOf("Czy przebije się do domu?", "glass", "pl")).toEqual(["Czy przebije się", "do domu?"]);
    expect(linesOf("Kiedy przestaną się zderzać?", "collide", "pl")).toEqual(["Kiedy przestaną", "się zderzać?"]); // (the infinitive's own)
    expect(linesOf("¿Cuándo se separan?", "doublePendulum", "es")).toEqual(["¿Cuándo", "se separan?"]); // (the Spanish one stands before its verb)
    // two such words in a row go over together, and a possessive leads on as an article does
    expect(linesOf("¿Llegará a su forma final?", "mergeRing", "es")).toEqual(["¿Llegará", "a su forma final?"]);
    expect(linesOf("Zgadniesz, co to za melodia?", "songRing", "pl")).toEqual(["Zgadniesz,", "co to za melodia?"]);
  });

  it("keeps the most even break where the first line would be left with one short word, and after any other word", () => {
    expect(linesOf("Toca una melodía conocida", "beatMachine", "es")).toEqual(["Toca una", "melodía conocida"]);
    expect(linesOf("Every colour finds its ring", "colourSort", "en")).toEqual(["Every colour", "finds its ring"]);
  });
});

// --- second-opening ---
describe("the second opening lines (ClipHooksAlt)", () => {
  /** A question, in the marks of its language. */
  const asks = (line: string) => line.endsWith("?");

  it("has one line per mode in en, pl and es, keyed as the first ones are", () => {
    for (const locale of LOCALES) {
      const alt = messages[locale].ClipHooksAlt;
      expect(alt, locale).toBeTruthy();
      expect([...Object.keys(alt)].sort(), locale).toEqual([...MODE_IDS].sort());
      expect(Object.keys(alt), locale).toEqual(Object.keys(messages.en.ClipHooks));
      for (const [mode, line] of Object.entries(alt)) expect(line.trim().length, `${locale} ClipHooksAlt.${mode}`).toBeGreaterThan(0);
    }
  });

  it("is another line, and another kind of line: a statement where the first asks, a question where the first states", () => {
    for (const locale of LOCALES) {
      const { ClipHooks: first, ClipHooksAlt: alt } = messages[locale];
      const all = [...Object.values(first), ...Object.values(alt)].map((line) => line.toLocaleLowerCase(locale));
      expect(new Set(all).size, `${locale}: no line is said twice`).toBe(all.length);
      for (const mode of MODE_IDS) {
        const at = `${locale} ${mode}: ${first[mode]} / ${alt[mode]}`;
        expect(asks(alt[mode]), at).toBe(!asks(first[mode]));
        if (locale === "es") expect(alt[mode].startsWith("¿"), at).toBe(asks(alt[mode]));
      }
    }
  });

  it("is plain and short: sentence case, no figure, no mark but the question's and a comma, at most 60 characters, seven words in English", () => {
    expect(LOOP_HUD_TEXT_MAX).toBe(60); // (the title field it is written into cuts at this length)
    for (const locale of LOCALES) {
      for (const [mode, line] of Object.entries(messages[locale].ClipHooksAlt)) {
        const at = `${locale} ClipHooksAlt.${mode}: ${line}`;
        expect(line.length, at).toBeLessThanOrEqual(LOOP_HUD_TEXT_MAX);
        expect(line, at).toMatch(/^¿?\p{Lu}[\p{Ll}, ]+\??$/u); // (one capital, the first letter; no figure that a setting would make untrue)
        expect(line, at).toBe(line.trim().replace(/\s+/g, " "));
        if (locale === "en") expect(line.split(" ").length, at).toBeLessThanOrEqual(7);
      }
    }
  });

  it("fits the head block as the first line does: whole, on one line or two of at most 22 characters, broken at a good place", () => {
    const LEADS_ON = /\s(?:a|an|the|to|of|at|and|or|el|la|los|las|un|una|al|del|de|en|y|o|w|z|i|u|na|do|po|ze|we|za|od|pod|dla)$/iu;
    for (const locale of LOCALES) {
      for (const mode of HOUSE_MODES) {
        const line = messages[locale].ClipHooksAlt[mode];
        const row = COUNTERS[mode];
        const [space, key] = row.label.includes(".") ? row.label.split(".") : ["Simulator", row.label];
        const counter: HeadCounter = { value: row.value, unit: row.unit, label: row.label ? messages[locale][space][key] : "", swatch: row.swatch ? "#ffffff" : undefined };
        const lay = headLayout(faces(), { hook: line, sub: "", counter, reserve: counterReserve(counter), note: "", verdict: null }, g);
        const at = `${locale} ClipHooksAlt.${mode}: ${JSON.stringify(lay.lines)} at ${lay.size}`;
        expect(lay.lines.join(" "), at).toBe(line);
        expect(lay.lines.length, at).toBeLessThanOrEqual(2);
        expect(lay.size, at).toBeGreaterThanOrEqual(HEAD.hookTwo);
        for (const part of lay.lines) expect(part.length, at).toBeLessThanOrEqual(LINE_MAX);
        if (lay.lines.length > 1) expect(lay.lines[0], at).not.toMatch(LEADS_ON);
        expect(lay.lines[1] ?? "", at).not.toMatch(/^się\s/u);
      }
    }
  });

  it("is true of the start look: the rules the lines name are the ones it plays", () => {
    expect(startSettings("multiply").multiplySpawnCount).toBeGreaterThan(1); // Every escape adds more balls
    expect(startSettings("grow").growLaw).toBe("multiply"); // Every bounce makes it bigger
    expect(startSettings("powerLayers").plSequence).toBe("double"); // Every hit makes it stronger
    expect(startSettings("doublePendulum").dpCount).toBeGreaterThan(1); // They start a hair apart
    expect(startSettings("hoops")).toMatchObject({ hpReturn: false }); // The hoops keep spinning faster
    expect(startSettings("stringBattle")).toMatchObject({ sbRule: "cut", sbLife: "strings" }); // Out of threads, out of the fight
    expect(startSettings("landClaim").lcRule).toBe("knock"); // Every block knocked off counts
    expect(startSettings("paddle").pdMisses).toBeGreaterThan(0); // Miss too often and it is over
    const { glassHp, glassStages } = startSettings("glass");
    expect(stageHp(glassHp, glassStages - 1)).toBeGreaterThan(stageHp(glassHp, 0)); // The glass gets thicker further down
    expect(startSettings("brickRebuild").brEvery).toBeGreaterThan(0); // Fewer bricks, more balls
    expect(startSettings("box")).toMatchObject({ boxSpeedRatio: "4:5:6" }); // Which one hits zero first?
    expect(startSettings("box").boxCountdown).toBeGreaterThan(0);
    expect(startSettings("illusion").ilType).toBe("lines"); // Every ball moves in a straight line
    expect(startSettings("beatMachine").bmSource).toBe("tune"); // How soon do you know the tune?
  });
});
// --- end second-opening ---

describe("a count that passes a thousand beside its hook", () => {
  /** What the canvas hands while each of them runs: the counts in the order they are seen, and the reserve they keep. */
  const RUNS: { mode: string; label: string; digits: number; at: (locale: string) => HeadCounter[]; source: string }[] = [
    { mode: "doublePendulum", label: "canvasHouseDpPlucks", digits: 4, at: (l) => [0, 9, 512, 999, 1000, 1186].map((n) => ({ value: houseCount(n, l) })), source: 'handCounter(dpCount, prog.spar || prog.strings > 0 ? houseCountRoom(4, L.locale) : "")' },
    { mode: "orbGrid", label: "canvasHouseOrbs", digits: 4, at: (l) => [{ value: "25.5", unit: "s" }, { value: "9.9", unit: "s" }, { value: "0.1", unit: "s" }, { value: houseCount(1089, l) }], source: "label: HW.orbs }, houseCountRoom(4, L.locale))" },
    { mode: "collide", label: "canvasCollideCount", digits: 5, at: (l) => [0, 7, 999, 1000, 9_999, 10_000, 40_650].map((n) => ({ value: houseCount(n, l) })), source: "collideHouseReserve(cpView, L.locale))" },
    { mode: "multipliers", label: "canvasMpHome", digits: 4, at: () => [0, 999, 1000, 2048].map((n) => ({ value: String(n) })), source: 'label: multLabels.home }, "0000")' },
    { mode: "illusion", label: "canvasCollideCount", digits: 4, at: (l) => [0, 999, 1000, 9_999].map((n) => ({ value: houseCount(n, l) })), source: "label: L.collideCount ?? DEFAULT_LABELS.collideCount! }, houseCountRoom(4, L.locale))" },
  ];

  it("keeps the hook's size and its lines from the first frame on, at 9:16, 4:5, 500 by 500 and 16:9, in three languages", () => {
    const canvas = read("src/components/simulator/Canvas.tsx");
    for (const run of RUNS) {
      expect(canvas, run.mode).toContain(run.source);
      for (const locale of LOCALES) {
        const hook = messages[locale].ClipHooks[run.mode];
        for (const [width, height] of [[1080, 1920], [1080, 1350], [500, 500], [1280, 720]] as const) {
          const { geometry } = headPlace(width, height);
          const seen = run.at(locale).map((count) => {
            beginHead(emptyHead(), undefined, locale);
            handHook(hook);
            handCounter({ ...count, label: messages[locale].Simulator[run.label] }, houseCountRoom(run.digits, locale));
            const lay = headLayout(faces(), endHead()!, geometry);
            return [lay.size, ...lay.lines];
          });
          for (const lines of seen) expect(lines, `${locale} ${run.mode} ${width}x${height}`).toEqual(seen[0]);
          expect(seen[0].slice(1).join(" "), `${locale} ${run.mode} ${width}x${height}`).toBe(hook);
        }
      }
    }
  });

  it("is given its room by the numeral the caller names, never less than the count's own, and none beside a verdict", () => {
    const reserveOf = (value: string, reserve?: string) => {
      beginHead(emptyHead(), undefined, "en");
      handCounter({ value }, reserve);
      return endHead()!.reserve;
    };
    expect([reserveOf("7"), reserveOf("7", "0,000"), reserveOf("7", "1,000"), reserveOf("12,345", "0,000"), reserveOf("25.5", "0000")]).toEqual(["000", "0,000", "0,000", "00,000", "0000"]);
    expect([houseCountRoom(4, "en"), houseCountRoom(4, "pl"), houseCountRoom(4, "es"), houseCountRoom(5, "en")]).toEqual(["0,000", "0000", "0000", "00,000"]);
    beginHead(emptyHead(), undefined, "en");
    handVerdict("Time.", { value: "1,186" });
    handCounter({ value: "7" }, "0,000");
    expect(endHead()!.reserve).toBeUndefined();
  });
});

describe("the reader (lib/loop/hud.ts loopHudHouseWords)", () => {
  const shown = { title: "classic", subtitle: "the rule", titleAlpha: 0.4 };

  it("says the mode's default hook at full strength when no title was typed, and only a typed subtitle", () => {
    expect(loopHudHouseWords({ title: "Classic", subtitle: "the rule", house: { hook: "Will it get out?", sub: "" } }, shown)).toEqual({ hook: "Will it get out?", sub: "", alpha: 1 });
    expect(loopHudHouseWords({ title: "Classic", subtitle: "my line", house: { hook: "Will  it get out? ", sub: " my  line" } }, shown)).toEqual({ hook: "Will it get out?", sub: "my line", alpha: 1 });
  });

  it("shows no hook for a mode without one: not the mode's name, not its loop words", () => {
    expect(loopHudHouseWords({ title: "Grow", subtitle: "every bounce makes it bigger", house: { hook: "", sub: "" } }, shown)).toEqual({ hook: "", sub: "", alpha: 1 });
  });

  it("lets a typed title win: the title and the subtitle as they were written, while the HUD's own frame shows them", () => {
    expect(loopHudHouseWords({ title: "  My own  hook", subtitle: "and a line" }, shown)).toEqual({ hook: "My own hook", sub: "and a line", alpha: 0.4 });
    expect(loopHudHouseWords({ title: "My own hook", subtitle: "and a line" }, { title: "", subtitle: "" })).toEqual({ hook: "", sub: "", alpha: 1 });
  });

  it("says a typed title with the typed subtitle alone when the page hands both over: never the mode's own subtitle over a typed hook", () => {
    // (the spec's subtitle is the mode's own, "the rule", while none was typed: the quiet line stays empty)
    expect(loopHudHouseWords({ title: "My own hook", subtitle: "the rule", house: { hook: "Will it get out?", sub: "", title: " My own  hook" } }, shown)).toEqual({ hook: "My own hook", sub: "", alpha: 0.4 });
    expect(loopHudHouseWords({ title: "My own hook", subtitle: "my line", house: { hook: "Will it get out?", sub: "my line", title: "My own hook" } }, shown)).toEqual({ hook: "My own hook", sub: "my line", alpha: 0.4 });
    // while the HUD's own frame does not show the title, neither does the block
    expect(loopHudHouseWords({ title: "My own hook", subtitle: "my line", house: { hook: "Will it get out?", sub: "my line", title: "My own hook" } }, { title: "", subtitle: "" })).toEqual({ hook: "", sub: "", alpha: 1 });
    // no title typed: the mode's hook, as before
    expect(loopHudHouseWords({ title: "Classic", subtitle: "the rule", house: { hook: "Will it get out?", sub: "", title: "  " } }, shown)).toEqual({ hook: "Will it get out?", sub: "", alpha: 1 });
  });

  it("says a subtitle's break as a comma on the one quiet line, and never doubles a mark the visitor wrote", () => {
    expect(loopHudHouseLine("first line / then this")).toBe("first line, then this");
    expect(loopHudHouseLine("first, / then this")).toBe("first, then this");
    expect(loopHudHouseLine("first. / Then this")).toBe("first. Then this");
    expect(loopHudHouseLine("ready? / go! / now")).toBe("ready? go! now");
    expect(loopHudHouseLine("one / two / three")).toBe("one, two, three");
    expect(loopHudHouseLine("  one  line  ")).toBe("one line");
    expect(loopHudHouseLine("a/b and 3 / 4")).toBe("a/b and 3, 4"); // (only the break as it is written, with its spaces)
    expect(loopHudHouseLine(" / ")).toBe("");
    expect(loopHudHouseLine("")).toBe("");
  });

  it("is wired in the page and the canvas: the page hands over the hook and the title that was typed, the canvas draws it in the house look only", () => {
    const page = read("src/components/simulator/Simulator.tsx");
    expect(page).toContain("if (!loopHudWords) return loopHudWords;");
    expect(page).toContain("const key = `ClipHooks.${s.mode}`;");
    expect(page).toContain('return { ...loopHudWords, house: { hook: t.has(key) ? t(key) : "", sub: s.loopHudSubtitle, title: s.loopHudTitle } };');
    const canvas = read("src/components/simulator/Canvas.tsx");
    expect(canvas).toContain("const words = hudSpec && hudFrame ? loopHudHouseWords(hudSpec, hudFrame) : houseHookWords(hookSpec!);");
    expect(canvas).toContain("handHook(held ? \"\" : capitalFirst(words.hook, locale), words.alpha, capitalFirst(loopHudHouseLine(words.sub), locale));");
    expect(canvas.match(/\? loopHudHouseWords\(/g)!.length).toBe(1);
    expect(canvas.slice(canvas.indexOf("? loopHudHouseWords(") - 300, canvas.indexOf("? loopHudHouseWords("))).toContain("if (house && (hudSpec || hookSpec)) {");
    // the start look's question (`clipHook`) comes the same way, without the loop HUD's own words and counter, and only while that is off
    expect(page).toContain("if (!s.clipHook || s.loopHud) return null;");
    expect(canvas).toContain("const hookSpec = hudSpec ? null : houseHookRef.current;");
    // ... and never over a title typed in the mode's own field (String Battle, Land Claim), nor over a pyramid of one colour
    // ... nor in a fight, which asks with its fighters' names (--- heavy-rules ---); a typed title still wins there
    expect(canvas).toContain('const held = (!!hookSpec && !hookSpec.title?.trim() && (!!headOpen()?.hook || oneColour)) || (!!flView && !ownWords?.title?.trim())');
    expect(read("src/components/simulator/stringCircleRenderer.ts")).toContain("if (this.title) handHook(this.title);");
    expect(read("src/components/simulator/landClaimRenderer.ts")).toContain("if (typed) handHook(typed);");
    // (set once, read once by the head, and once by Fight League's layer, which keeps its own question off without one: nothing else knows it)
    expect(canvas).toContain("flLayer.question = !!houseHookRef.current || !!loopHudRef.current;");
    expect(canvas.match(/houseHookRef\.current/g)!.length).toBe(3);
    // the other looks draw the loop HUD from the spec's title, as before: nothing but the house reader reads `house`
    const hud = read("src/lib/loop/hud.ts");
    expect(hud.match(/spec\.house/g)!.length).toBe(1);
    const code = hud.split("\n").filter((line) => !/^\s*(\/\*|\*|\/\/)/.test(line)).join("\n"); // (the file without its comment lines)
    const reader = code.slice(code.indexOf("export function loopHudHouseWords("), code.indexOf("export function loopHudHouseLine("));
    expect(code.match(/\bhouse\.(hook|sub|title)\b/g)!.length).toBe(4);
    expect(reader.match(/\bhouse\.(hook|sub|title)\b/g)!.length).toBe(4); // (all four in the reader)
    expect(reader).toContain("const house = spec.house;");
  });
});
