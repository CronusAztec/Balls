import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { MODE_IDS } from "@/lib/physics/types";
import { rowShift, showFocusInRow, showInRow } from "@/lib/rowIntoView";
import { closedLine } from "@/lib/modeSearch";
import { pageLine } from "@/i18n/oneLetterWords";
import { modePageLooks, modePageOtherLooks } from "@/lib/modePages";
import { cardHref } from "@/lib/thumbnails/heroMoments";
import { THUMB_QUALITIES, THUMB_TALL_MAX_BYTES, THUMB_TALL_SIZE, THUMB_TALL_STEPS } from "@/lib/thumbnails/heroFrame";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * --- plate-redesign --- The last fixes of the modes index, the gallery and the mode pages: rows that scroll sideways show the item a
 * visitor reaches, a mode page offers no look twice, its tall pictures are a clip's frame, and the header knows its Modes pages.
 */
const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

describe("a row that scrolls sideways (rowIntoView)", () => {
  const row = { left: 0, right: 390 };

  it("scrolls an item past its fade back into view, and leaves one that is clear of both ends", () => {
    // "Loops 12" of the landing page's row at 390 px: 365 to 445, with 48 px of fade at the end
    expect(rowShift({ left: 365, right: 445 }, row)).toBe(445 - 390 + 48);
    expect(rowShift({ left: 100, right: 180 }, row)).toBe(0);
    expect(rowShift({ left: 270, right: 342 }, row)).toBe(0);
    expect(rowShift({ left: -30, right: 40 }, row)).toBe(-46);
  });

  it("shows an item wider than the row from its start", () => {
    expect(rowShift({ left: 60, right: 700 }, row)).toBe(44);
  });

  const box = (left: number, right: number) => ({ getBoundingClientRect: () => ({ left, right, width: right - left }) });
  it("moves the row alone, for an item that is drawn, and for the keyboard's focus only", () => {
    const scroller = { ...box(0, 390), scrollLeft: 10 };
    showInRow(box(365, 445) as unknown as Element, scroller as unknown as Element);
    expect(scroller.scrollLeft).toBe(113);
    showInRow(box(0, 0) as unknown as Element, scroller as unknown as Element);
    expect(scroller.scrollLeft).toBe(113);
    const focus = (ring: boolean) => ({ target: { ...box(365, 445), matches: (s: string) => ring && s === ":focus-visible" } as unknown as Element });
    showFocusInRow(focus(false), scroller as unknown as Element); // (a mouse press: a moved row would lose the click)
    expect(scroller.scrollLeft).toBe(113);
    showFocusInRow(focus(true), scroller as unknown as Element);
    expect(scroller.scrollLeft).toBe(216);
  });

  it("serves the landing page's row, the wall's chips and the gallery's two rows, whose radio buttons lie on their own choices", () => {
    expect(read("src/components/site/ShelfLink.tsx")).toContain('onFocus={(e) => showFocusInRow(e, e.currentTarget.closest("ul"))}');
    expect(read("src/components/site/ModesOverview.tsx")).toContain("onFocus={(e) => showFocusInRow(e, chipsRef.current)");
    const memory = read("src/components/site/GalleryShelfMemory.tsx");
    expect(memory).toMatch(/show\(shelfRadio\);\s*show\(modeRadio\);/);
    expect(memory).toMatch(/show\(input\);\s*write\(\);/);
    expect(memory).toContain('showFocusInRow({ target: input }, input.closest("[data-gallery-row]"))');
    const gallery = read("src/app/[locale]/gallery/page.tsx");
    expect(gallery.match(/data-gallery-row=""/g) ?? []).toHaveLength(2);
    expect(gallery.match(/<input type="radio"/g) ?? []).toHaveLength(3);
    expect(gallery).not.toMatch(/<input type="radio"[^>]*sr-only/);
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.gallery-pick \{\s*@apply relative inline-flex/);
    expect(css).toMatch(/\.gallery-pick > input \{\s*@apply absolute inset-0/);
  });
});

describe("a look's name in Polish", () => {
  it("leaves no one-letter word at a line's end in the gallery and under a mode page's looks (\"Neonowe spadanie w rytm\")", () => {
    expect(pageLine("pl", "Neonowe spadanie w rytm")).toBe("Neonowe spadanie w\u00a0rytm");
    expect(read("src/app/[locale]/gallery/page.tsx").match(/<h3 className="gallery-name">\{pageLine\(lang, name\)\}<\/h3>/g) ?? []).toHaveLength(2);
    expect(read("src/app/[locale]/modes/[mode]/page.tsx")).toContain("{pageLine(lang, presetName)}.</b>");
  });
});

describe("the mode pages", () => {
  it("offer as other looks at least one, and never the run of the main button again", () => {
    for (const mode of MODE_IDS) {
      const other = modePageOtherLooks(modePageLooks(mode));
      expect(other.length, mode).toBeGreaterThan(0);
      expect(other.some((look) => look.kind === "plain"), mode).toBe(true);
      expect(other.map((look) => look.href), mode).not.toContain(cardHref(mode));
    }
    expect(read("src/app/[locale]/modes/[mode]/page.tsx")).toContain("const otherLooks = modePageOtherLooks(looks);");
  });

  it("show a 9:16 picture of their language once it is there: a small WebP, for every mode or for none", () => {
    expect(THUMB_TALL_SIZE.width / THUMB_TALL_SIZE.height).toBe(9 / 16);
    const dir = path.join(ROOT, "public", "modes", "tall");
    const locales = ["en", "pl", "es"];
    const counts = locales.map((locale) => {
      const files = fs.existsSync(path.join(dir, locale)) ? fs.readdirSync(path.join(dir, locale)) : [];
      for (const file of files) {
        expect(MODE_IDS.map((id) => `${id}.webp`), `${locale}/${file}`).toContain(file);
        const buf = fs.readFileSync(path.join(dir, locale, file));
        expect(buf.toString("ascii", 8, 12), `${locale}/${file}`).toBe("WEBP");
        expect(buf.length, `${locale}/${file}`).toBeLessThan(THUMB_TALL_MAX_BYTES);
      }
      return files.length;
    });
    for (const count of counts) expect([0, MODE_IDS.length]).toContain(count);
    expect(new Set(counts).size).toBe(1);
    // the frames are a free visitor's: the script that draws them refuses one without the watermark
    expect(read("scripts/lib/clip-frames.mjs")).toContain("carries no watermark, so it is not used");
    expect(read("scripts/generate-mode-previews.mjs")).toContain("query: hero.cardQuery(mode)");
  });

  it("write a frame of fine lines a size smaller instead of smeared or not at all, 9:16 at every size", () => {
    expect(THUMB_TALL_STEPS[0]).toMatchObject(THUMB_TALL_SIZE);
    for (const [i, step] of THUMB_TALL_STEPS.entries()) {
      expect(step.width / step.height).toBe(9 / 16);
      if (i > 0) expect(step.width).toBeLessThan(THUMB_TALL_STEPS[i - 1].width);
    }
    // the last step tries every quality there is, and no step is narrower than a phone's plate
    expect(THUMB_TALL_STEPS.at(-1)!.clear).toBe(Math.min(...THUMB_QUALITIES));
    expect(THUMB_TALL_STEPS.at(-1)!.width).toBeGreaterThanOrEqual(420);
    expect(read("scripts/generate-mode-previews.mjs")).toContain("for (const step of hero.THUMB_TALL_STEPS)");
  });
});

describe("the modes wall and the header", () => {
  it("keeps the chosen chip clear of the row's fade and gives the focus ring room in the rows that scroll", () => {
    const wall = read("src/components/site/ModesOverview.tsx");
    expect(wall).toContain("box.right > frame.right - 48)");
    expect(wall).toContain('"sm:-ml-6 sm:-mr-1 sm:pl-6 sm:pr-1" : "sm:-mx-1 sm:px-1"');
    expect(wall).toMatch(/overflow-x-auto px-4 py-1 [^"]*sm:-mr-1 sm:pl-6 sm:pr-1 [^"]*" data-testid="modes-recent"/);
    expect(read("src/components/site/Hero.tsx")).toContain("sm:-mx-1 sm:flex-wrap sm:px-1");
  });

  it("closes a lab game's line with a full stop, once, in every language", () => {
    expect(closedLine("Jump on the bar, break the ceiling")).toBe("Jump on the bar, break the ceiling.");
    for (const done of ["Will it get out?", "One ball.", ""]) expect(closedLine(done)).toBe(done);
    for (const m of [en, pl, es]) for (const game of Object.values(m.Blueprints as Record<string, unknown>)) {
      const line = game && typeof game === "object" ? (game as { line?: string }).line : undefined;
      if (line) expect(closedLine(line)).toMatch(/[^.!?…][.!?…]$/);
    }
    expect(read("src/components/site/ModesOverview.tsx").match(/closedLine\(game\.line\)/g) ?? []).toHaveLength(2);
  });

  it("rests under the page's real header after a chip, a sort or a search, and takes the plate from the focus only for a pointer that moved", () => {
    const wall = read("src/components/site/ModesOverview.tsx");
    expect(wall).toContain("parseFloat(getComputedStyle(barRef.current).top)");
    expect(wall).toContain("if (box.top < barStop() ||");
    expect(wall).toContain(": barStop() + (beside ? 24 : 0)) + bar.getBoundingClientRect().height");
    expect(wall).toContain("if (plateOfFocus.current && (!at || (at.x === e.clientX && at.y === e.clientY))) return;");
    expect(wall).toContain("return { onPointerEnter: onRow, onPointerMove: onRow };");
    expect(wall.match(/\{\.\.\.pointAt\(/g) ?? []).toHaveLength(4);
    expect(wall).not.toMatch(/onFocus=\{\(\) => (\([^)]*\), )?setPointed/);
  });

  it("marks Modes on the modes index and the mode pages as the part of the site they are in, not as the page itself", () => {
    const navbar = read("src/components/site/Navbar.tsx");
    expect(navbar).toMatch(/isCurrent\(href\) \? "page" : href === "\/#modes" && \(pathname === MODE_PAGES_PATH \|\| pathname\.startsWith\(`\$\{MODE_PAGES_PATH\}\/`\)\) \? "true" : undefined/);
    expect(navbar.match(/aria-current=\{current(Of\(link\.href\))?\}/g) ?? []).toHaveLength(2);
  });
});
