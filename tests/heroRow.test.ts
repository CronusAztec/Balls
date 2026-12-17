import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { MODE_IDS } from "@/lib/physics/types";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * --- first-screen --- (round five S4.2) The phone's picture row on the landing page (Hero.tsx, `HERO_MODES`, below 1024 px):
 * four of the site's own modes, each with its card picture under public/modes/ and a name in every locale. The battle card is
 * Square Battle Royale, the site's own squares, not Fight League's characters. Read from the source: the component itself
 * pulls in the page's router and messages.
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function heroModes(): string[] {
  const src = read("src/components/site/Hero.tsx");
  const list = src.match(/export const HERO_MODES: readonly ModeId\[\] = \[([^\]]*)\];/);
  expect(list, "HERO_MODES is declared as one array literal").not.toBeNull();
  return [...list![1].matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
}

describe("first-screen: the phone's row of four", () => {
  it("holds four different modes, Classic, Square Battle Royale, Maze Escape and Song Ring, and not Fight League", () => {
    const ids = heroModes();
    expect(ids).toEqual(["classic", "battle", "maze", "songRing"]);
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

// --- first-screen --- (closing fix) the preview's accessible name says what its badge says: Running while it plays, Preview else
describe("first-screen: the preview's name", () => {
  it("is the badge's own word and the mode's name, in en, pl and es", () => {
    for (const [locale, catalog] of Object.entries({ en, pl, es })) {
      const hero = (catalog.SiteRedesign as { hero: Record<string, string> }).hero;
      expect(hero.liveLabel, locale).toBe(`${hero.live}: {mode}`);
      expect(hero.previewLabel, locale).toBe(`${hero.preview}: {mode}`);
    }
    const src = read("src/components/site/LivePreview.tsx");
    expect(src).toMatch(/aria-label=\{t\(live \? "hero\.liveLabel" : "hero\.previewLabel", \{ mode: name \}\)/);
    expect(src).toMatch(/\{live \? t\("hero\.live"\) : t\("hero\.preview"\)\}/);
  });
});
