import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { MODE_IDS } from "@/lib/physics/types";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * --- first-screen --- (round five S4.2) The pictures of the landing page's first screen: four of the site's own modes, each
 * with its card picture under public/modes/ and a name in every locale, and never Fight League's league of other people's
 * characters. Read from the source: the component itself pulls in the page's router and messages.
 * --- plate-redesign --- The phone's row of four pictures (Hero.tsx, `HERO_MODES`) is gone: the hero's pictures are the live
 * plate's, on a phone too, so the four are the plate's (LivePreview.tsx, `MODES`): Classic, Multiply, Ball Drop and Grow.
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function heroModes(): string[] {
  const src = read("src/components/site/LivePreview.tsx");
  const list = src.match(/const MODES: readonly HeroMode\[\] = \[([^\]]*)\];/);
  expect(list, "MODES is declared as one array literal").not.toBeNull();
  return [...list![1].matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
}

describe("first-screen: the plate's four", () => {
  it("holds four different modes, Classic, Multiply, Ball Drop and Grow, and not Fight League", () => {
    const ids = heroModes();
    expect(ids).toEqual(["classic", "multiply", "drop", "grow"]);
    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain("fightLeague");
    for (const id of ids) expect(MODE_IDS as readonly string[]).toContain(id);
  });

  it("gives each its card picture and a name in en, pl and es", () => {
    const messages = ["en", "pl", "es"].map((l) => JSON.parse(read(`messages/${l}.json`)) as { Modes: Record<string, { name?: string }> });
    for (const id of heroModes()) {
      expect(fs.existsSync(path.join(ROOT, "public", "modes", `${id}.webp`)), `public/modes/${id}.webp`).toBe(true);
      for (const m of messages) expect(m.Modes[id]?.name ?? "").not.toBe("");
    }
  });
});

// --- first-screen --- (closing fix) the preview's accessible name says what its slate says: Playing while it plays, Preview else
describe("first-screen: the preview's name", () => {
  it("is the slate's own word and the mode's name, in en, pl and es", () => {
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const hero = (catalog.SiteRedesign as { hero: Record<string, string> }).hero;
      expect(hero.liveLabel, locale).toBe(`${hero.live}: {mode}`);
      expect(hero.previewLabel, locale).toBe(`${hero.preview}: {mode}`);
    }
    const src = read("src/components/site/LivePreview.tsx");
    expect(src).toMatch(/aria-label=\{t\(live \? "hero\.liveLabel" : "hero\.previewLabel", \{ mode: name \}\)/);
    expect(src).toMatch(/\{live \? t\("hero\.live"\) : t\("hero\.preview"\)\}/);
  });

  // --- plate-redesign --- the slate's Pause is named for what a press does, and its visible word is the first of that name
  // (WCAG 2.5.3: who says the word they see reaches the button)
  it("names Pause and Play by names that start with the slate's words, in en, pl and es", () => {
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const hero = (catalog.SiteRedesign as { hero: Record<string, string> }).hero;
      expect(hero.previewPause.startsWith(`${hero.pause} `), locale).toBe(true);
      expect(hero.previewPlay.startsWith(`${hero.play} `), locale).toBe(true);
      expect(hero.next, locale).not.toBe("");
    }
    const src = read("src/components/site/LivePreview.tsx");
    expect(src).toContain('aria-label={t(stopped ? "hero.previewPlay" : "hero.previewPause")}');
    expect(src).toContain('{t(stopped ? "hero.play" : "hero.pause")}');
  });
});
