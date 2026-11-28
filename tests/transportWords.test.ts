/*
 * --- transport-words --- (Round two, C9) The studio's transport bar says as many of its words as fit on one line
 * (src/components/simulator/studio/transportWords.ts). The fitter runs against a model of the bar here: a wrapping flex row
 * of groups whose buttons are as wide as the browser measured them at 1280 px (en, pl, es), so each case is a real bar.
 */
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { TRANSPORT_WORDS, WORD_OFF, fitTransportWords, onOneLine, type WordBar, type WordLabel } from "@/components/simulator/studio/transportWords";

/** A button: its width with its icon alone, and what its word adds (the word and the 8 px gap), when it has one. */
interface ModelButton {
  w: number;
  word?: { name: string; adds: number };
}

/** A model of the bar: groups of buttons (6 px apart) in a flex row that wraps (12 px between groups), `content` px wide. */
function modelBar(content: number, groups: ModelButton[][], fastRunning = false) {
  const labels = groups.flat().filter((b) => b.word).map((b) => {
    const attrs = new Map<string, string>([["data-word", b.word!.name]]);
    const label: WordLabel & { button: ModelButton } = {
      button: b,
      getAttribute: (n) => attrs.get(n) ?? null,
      setAttribute: (n, v) => void attrs.set(n, v),
      removeAttribute: (n) => void attrs.delete(n),
    };
    return label;
  });
  const shown = (b: ModelButton) => !!b.word && labels.find((l) => l.button === b)!.getAttribute(WORD_OFF) === null;
  const widthOf = (g: ModelButton[]) => g.reduce((sum, b) => sum + b.w + (shown(b) ? b.word!.adds : 0), 0) + 6 * Math.max(0, g.length - 1);
  const layout = () => {
    let row = 0;
    let x = 0;
    return groups.map((g) => {
      const w = widthOf(g);
      if (x > 0 && x + 12 + w > content) {
        row++;
        x = 0;
      }
      x += (x > 0 ? 12 : 0) + w;
      return { w, top: row * 44, bottom: row * 44 + 32 };
    });
  };
  const bar: WordBar = {
    get scrollWidth() {
      return Math.max(content, ...layout().map((b) => b.w));
    },
    clientWidth: content,
    get children() {
      return layout().map((box) => ({ getBoundingClientRect: () => box }));
    },
    querySelector: (sel) => (sel === '[data-fast-export="running"]' && fastRunning ? {} : null),
    querySelectorAll: () => labels,
  };
  return { bar, lines: () => new Set(layout().map((b) => b.top)).size };
}

// the buttons at 1280 px (Chromium, the site's fonts): icon-alone width and what each word adds
const BAR = {
  en: { start: 136, record: 157, find: 122, fast: 75, share: 99, restart: 50, restartRun: 155 },
  pl: { start: 163, record: 155, find: 132, fast: 95, share: 172, restart: 121, restartRun: 223 },
  es: { start: 145, record: 156, find: 156, fast: 120, share: 181, restart: 58, restartRun: 164 },
} as const;
type Lang = keyof typeof BAR;
const right = (l: Lang): ModelButton[] => [
  { w: 42, word: { name: "find", adds: BAR[l].find } },
  { w: BAR[l].record },
  { w: 71, word: { name: "fast", adds: BAR[l].fast } },
  { w: 40, word: { name: "share", adds: BAR[l].share } },
];
const idle = (l: Lang): ModelButton[][] => [[{ w: BAR[l].start }], right(l)];
const running = (l: Lang): ModelButton[][] => [[{ w: 104 }, { w: 40, word: { name: "restart", adds: BAR[l].restart } }], [{ w: 140 }], right(l)];
const over = (l: Lang): ModelButton[][] => [[{ w: BAR[l].restartRun }], right(l)];

describe("the transport bar's words (studio/transportWords.ts)", () => {
  it("knows a wrapped row: an item wholly below the first line, or a row wider than the bar", () => {
    expect(onOneLine([{ top: 0, bottom: 32 }, { top: 2, bottom: 30 }], 700, 700)).toBe(true);
    expect(onOneLine([{ top: 0, bottom: 32 }, { top: 44, bottom: 76 }], 700, 700)).toBe(false);
    expect(onOneLine([{ top: 0, bottom: 32 }], 760, 700)).toBe(false);
    // (an empty group takes no room: Start and Pause are gone while Find searches)
    expect(onOneLine([{ top: 16, bottom: 16 }, { top: 0, bottom: 32 }], 700, 700)).toBe(true);
  });

  it("at 1280 px before a run: Fast export and Copy share link in English; Fast export in Polish and Spanish, whose share words do not fit; one line in all", () => {
    const want: Record<Lang, string[]> = { en: ["fast", "share"], pl: ["fast"], es: ["fast"] };
    for (const l of ["en", "pl", "es"] as const) {
      const { bar, lines } = modelBar(708, idle(l));
      expect(fitTransportWords(bar), l).toEqual(want[l]);
      expect(lines(), l).toBe(1);
    }
  });

  it("at 1280 px while a run plays (the speeds take 152 px): Restart's word where it fits, one line in all three (Polish wrapped before)", () => {
    const want: Record<Lang, string[]> = { en: ["restart"], pl: [], es: ["restart"] };
    for (const l of ["en", "pl", "es"] as const) {
      const { bar, lines } = modelBar(708, running(l));
      expect(fitTransportWords(bar), l).toEqual(want[l]);
      expect(lines(), l).toBe(1);
    }
  });

  it("at 1280 px after a run (Restart Simulation, no speeds): Fast export in every language, one line (Polish wrapped before)", () => {
    for (const l of ["en", "pl", "es"] as const) {
      const { bar, lines } = modelBar(708, over(l));
      expect(fitTransportWords(bar)[0], l).toBe("fast");
      expect(lines(), l).toBe(1);
    }
  });

  it("gives every word on a wide bar, none where even the icons wrap (a phone) or while a fast export's progress takes the room", () => {
    for (const l of ["en", "pl", "es"] as const) expect(fitTransportWords(modelBar(1268, running(l)).bar), l).toEqual([...TRANSPORT_WORDS]);
    const phone = modelBar(358, running("en"));
    expect(fitTransportWords(phone.bar)).toEqual([]);
    expect(fitTransportWords(modelBar(1268, idle("en"), true).bar)).toEqual([]);
  });

  it("goes best first, and a word that does not fit lets a later, shorter one try", () => {
    // en while a run plays at 1440 px (868): Fast export and Copy share link, then Find (122) does not fit and Restart (50) does
    expect(fitTransportWords(modelBar(868, running("en")).bar)).toEqual(["fast", "share", "restart"]);
    expect(TRANSPORT_WORDS).toEqual(["fast", "share", "restart", "find"]);
  });

  it("the page marks the bar's four words and nothing else decides them: no container widths, the speeds take no room before a run", () => {
    const sim = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    const bar = sim.slice(sim.indexOf('className="studio-transport'), sim.indexOf("{/* --- run-end --- what to do next once the run is over"));
    expect(bar.length).toBeGreaterThan(1000);
    for (const word of ["restart", "find", "share"]) expect(bar).toContain(`<span data-word="${word}" className="data-[word-off]:sr-only">`);
    expect(bar).toContain('labelClassName="data-[word-off]:sr-only" labelWord="fast"');
    expect(bar).not.toMatch(/@\[\d+rem\]:not-sr-only/);
    expect(bar).toMatch(/\? "flex items-center" : "hidden"\}>\s*<Segmented label=\{t\("SiteRedesign\.studio\.speed"\)\}/);
    expect(bar).toMatch(/data-word-steady \/\* --- transport-words --- \(Link copied! is shorter in every language\) \*\/>/);
    expect(sim).toContain("useTransportWords(transportRef);");
    const fast = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/sections/FastExportSection.tsx"), "utf8");
    expect(fast).toContain("<span className={labelClassName} data-word={labelWord");
  });

  it("Link copied! is no longer than Copy share link in any language (the share button's words never need a new fit)", () => {
    for (const l of ["en", "pl", "es"]) {
      const m = JSON.parse(fs.readFileSync(path.join(process.cwd(), `messages/${l}.json`), "utf8"));
      expect(m.Simulator.shareLinkCopied.length, l).toBeLessThan(m.Simulator.shareLink.length);
    }
  });
});
