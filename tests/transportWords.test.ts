/*
 * --- transport-words --- (Round two, C9) The studio's transport bar says as many of its words as fit on one line
 * (src/components/simulator/studio/transportWords.ts). The fitter runs against a model of the bar here: a wrapping flex row
 * of groups whose buttons are as wide as the browser measured them at 1280 px (en, pl, es), so each case is a real bar.
 * --- transport-words --- (C-g3 review) Before and after a run, Start or Restart Simulation stands over the unseen room of a
 * run's controls (Pause 104 px, Restart without its word 40 px, the speeds 140 px), so the words, and the buttons that carry
 * them, are the same in every state.
 */
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { ROOM_OFF, RUN_ROOM, TRANSPORT_WORDS, WORD_OFF, fitTransportWords, onOneLine, type TransportWord, type WordBar, type WordLabel } from "@/components/simulator/studio/transportWords";

/**
 * A button: its width with its icon alone, and what its word adds (the word and the 8 px gap), when it has one. Start and
 * Restart Simulation stand over the run's room (`room`): while the bar holds it they are as wide as the room.
 */
interface ModelButton {
  w: number;
  word?: { name: string; adds: number };
  room?: number;
}

/** A model of the bar: groups of buttons (6 px apart) in a flex row that wraps (12 px between groups), `content` px wide. */
function modelBar(content: number, groups: ModelButton[][], fastRunning = false) {
  const attrsOf = () => new Map<string, string>();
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
  const roomAttrs = attrsOf();
  const hasRoom = groups.flat().some((b) => b.room);
  const room: WordLabel | null = hasRoom ? { getAttribute: (n) => roomAttrs.get(n) ?? null, setAttribute: (n, v) => void roomAttrs.set(n, v), removeAttribute: (n) => void roomAttrs.delete(n) } : null;
  const roomHeld = () => !!room && room.getAttribute(ROOM_OFF) === null;
  const shown = (b: ModelButton) => !!b.word && labels.find((l) => l.button === b)!.getAttribute(WORD_OFF) === null;
  const widthOfButton = (b: ModelButton) => (b.room && roomHeld() ? Math.max(b.w, b.room) : b.w) + (shown(b) ? b.word!.adds : 0);
  const widthOf = (g: ModelButton[]) => g.reduce((sum, b) => sum + widthOfButton(b), 0) + 6 * Math.max(0, g.length - 1);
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
      return { w, top: row * 44, bottom: row * 44 + 32, right: x };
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
    querySelector: (sel) => (sel === '[data-fast-export="running"]' && fastRunning ? {} : sel === `[${RUN_ROOM}]` ? room : null),
    querySelectorAll: () => labels,
  };
  /** Where the last group (Find, Record Video, Fast export, Copy share link; ml-auto: at the bar's end) starts, on one line. */
  const rightGroupWidth = () => layout()[layout().length - 1].w;
  return { bar, lines: () => new Set(layout().map((b) => b.top)).size, roomHeld, rightGroupWidth };
}

// the buttons at 1280 px (Chromium, the site's fonts): icon-alone width and what each word adds
const BAR = {
  en: { start: 136, record: 157, find: 122, fast: 75, share: 99, restart: 50, restartRun: 155 },
  pl: { start: 163, record: 155, find: 132, fast: 95, share: 172, restart: 121, restartRun: 223 },
  es: { start: 145, record: 156, find: 156, fast: 120, share: 181, restart: 58, restartRun: 164 },
} as const;
type Lang = keyof typeof BAR;
const LANGS = ["en", "pl", "es"] as const;
/** The room of a run's controls: Pause (min-w-[6.5rem]), 6 px, Restart without its word, 12 px, the 1x-8x speeds. */
const RUN_ROOM_W = 104 + 6 + 40 + 12 + 140;
const right = (l: Lang): ModelButton[] => [
  { w: 42, word: { name: "find", adds: BAR[l].find } },
  { w: BAR[l].record },
  { w: 71, word: { name: "fast", adds: BAR[l].fast } },
  { w: 40, word: { name: "share", adds: BAR[l].share } },
];
const idle = (l: Lang): ModelButton[][] => [[{ w: BAR[l].start, room: RUN_ROOM_W }], right(l)];
const running = (l: Lang): ModelButton[][] => [[{ w: 104 }, { w: 40, word: { name: "restart", adds: BAR[l].restart } }], [{ w: 140 }], right(l)];
const over = (l: Lang): ModelButton[][] => [[{ w: BAR[l].restartRun, room: RUN_ROOM_W }], right(l)];
/** The words of the bar's right-hand group (all but Restart's, a run's own). */
const rightWords = (words: TransportWord[]) => words.filter((w) => w !== "restart");

describe("the transport bar's words (studio/transportWords.ts)", () => {
  it("knows a wrapped row: an item wholly below the first line, or a row wider than the bar", () => {
    expect(onOneLine([{ top: 0, bottom: 32 }, { top: 2, bottom: 30 }], 700, 700)).toBe(true);
    expect(onOneLine([{ top: 0, bottom: 32 }, { top: 44, bottom: 76 }], 700, 700)).toBe(false);
    expect(onOneLine([{ top: 0, bottom: 32 }], 760, 700)).toBe(false);
    // (an empty group takes no room: Start and Pause are gone while Find searches)
    expect(onOneLine([{ top: 16, bottom: 16 }, { top: 0, bottom: 32 }], 700, 700)).toBe(true);
  });

  it("at 1280 px: no word of the right-hand group fits a playing run's bar in any language, so none shows before or after it either (C9 showed Fast export before a run and took it away at Start); Restart's word while a run plays where it fits; one line in all", () => {
    const restartWord: Record<Lang, string[]> = { en: ["restart"], pl: [], es: ["restart"] };
    for (const l of LANGS) {
      const before = modelBar(708, idle(l));
      expect(fitTransportWords(before.bar), l).toEqual([]);
      expect(before.roomHeld(), l).toBe(true);
      expect(before.lines(), l).toBe(1);
      const during = modelBar(708, running(l));
      expect(fitTransportWords(during.bar), l).toEqual(restartWord[l]);
      expect(during.lines(), l).toBe(1);
      const after = modelBar(708, over(l));
      expect(fitTransportWords(after.bar), l).toEqual([]);
      expect(after.roomHeld(), l).toBe(true);
      expect(after.lines(), l).toBe(1);
      // the right-hand group is as wide in all three states, so its buttons stay where they are
      expect(new Set([before.rightGroupWidth(), during.rightGroupWidth(), after.rightGroupWidth()]).size, l).toBe(1);
    }
  });

  it("at 1366 px (794 px of bar): Fast export before, during and after a run in all three languages", () => {
    for (const l of LANGS) {
      for (const state of [idle, running, over]) expect(rightWords(fitTransportWords(modelBar(794, state(l)).bar)), `${l} ${state.name}`).toEqual(["fast"]);
    }
  });

  it("gives the right-hand group the same words before, during and after a run at every width where a run's bar keeps to one line, in every language", () => {
    let held = 0;
    for (const l of LANGS) {
      for (let content = 560; content <= 1400; content += 2) {
        const during = modelBar(content, running(l));
        const words = fitTransportWords(during.bar);
        if (during.lines() > 1) continue; // (a run's controls wrap: a phone, where the bar moves at Start as it always did)
        held++;
        for (const state of [idle, over]) {
          const bar = modelBar(content, state(l));
          expect(rightWords(fitTransportWords(bar.bar)), `${l} ${content} ${state.name}`).toEqual(rightWords(words));
          expect(bar.roomHeld(), `${l} ${content} ${state.name}`).toBe(true);
          expect(bar.lines(), `${l} ${content} ${state.name}`).toBe(1);
          expect(bar.rightGroupWidth(), `${l} ${content} ${state.name}`).toBe(during.rightGroupWidth());
        }
      }
    }
    expect(held).toBeGreaterThan(1000);
  });

  it("gives every word on a wide bar, none where even the icons wrap (a phone, which lets the run's room go) or while a fast export's progress takes the room", () => {
    for (const l of LANGS) expect(fitTransportWords(modelBar(1268, running(l)).bar), l).toEqual([...TRANSPORT_WORDS]);
    for (const l of LANGS) expect(fitTransportWords(modelBar(1268, idle(l)).bar), l).toEqual(["fast", "share", "find"]);
    const phone = modelBar(358, running("en"));
    expect(fitTransportWords(phone.bar)).toEqual([]);
    const phoneIdle = modelBar(358, idle("en"));
    expect(fitTransportWords(phoneIdle.bar)).toEqual([]);
    expect(phoneIdle.roomHeld()).toBe(false);
    expect(fitTransportWords(modelBar(1268, idle("en"), true).bar)).toEqual([]);
    // a bar that grows again takes the room back
    const roomy = modelBar(708, idle("en"));
    fitTransportWords(phoneIdle.bar);
    fitTransportWords(roomy.bar);
    expect(roomy.roomHeld()).toBe(true);
  });

  it("goes best first, and a word that does not fit lets a later, shorter one try; Restart's comes last", () => {
    // en while a run plays at 1440 px (868): Fast export and Copy share link, then Find (122) does not fit and Restart (50) does
    expect(fitTransportWords(modelBar(868, running("en")).bar)).toEqual(["fast", "share", "restart"]);
    expect(fitTransportWords(modelBar(868, idle("en")).bar)).toEqual(["fast", "share"]);
    expect(TRANSPORT_WORDS).toEqual(["fast", "share", "find", "restart"]);
  });

  it("the page marks the bar's four words and nothing else decides them: no container widths; before and after a run Start and Restart Simulation stand over the room of a run's controls", () => {
    const sim = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    const bar = sim.slice(sim.indexOf('className="studio-transport'), sim.indexOf("{/* --- run-end --- what to do next once the run is over"));
    expect(bar.length).toBeGreaterThan(1000);
    for (const word of ["restart", "find", "share"]) expect(bar).toContain(`<span data-word="${word}" className="data-[word-off]:sr-only">`);
    expect(bar).toContain('labelClassName="data-[word-off]:sr-only" labelWord="fast"');
    expect(bar).not.toMatch(/@\[\d+rem\]:(not-sr-only|flex)/);
    expect(sim).toContain("const runPlays = isStarted && !finished;");
    // while a run plays: Pause, Restart, the speeds; otherwise the room, unseen, with Start or Restart Simulation over it
    const playing = bar.slice(bar.indexOf("{runPlays ? ("), bar.indexOf(") : ("));
    expect(playing).toContain('className="min-w-[6.5rem]"');
    expect(playing).toContain("<Segmented label={t(\"SiteRedesign.studio.speed\")}");
    const idle = bar.slice(bar.indexOf(") : ("), bar.indexOf('<div className="ml-auto flex items-center gap-1.5">'));
    expect(idle).toContain('<div data-run-room="" className="invisible col-start-1 row-start-1 flex items-center gap-x-3 data-[room-off]:hidden">');
    // (the room is Pause's min width and Restart's without its word: Button sm's px-3 around a 16 px icon, 2.5rem)
    expect(idle).toMatch(/<span className="w-\[6\.5rem\]" \/>\s*<span className="w-10" \/>/);
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/ui/Button.tsx"), "utf8")).toContain('sm: "h-8 px-3 text-sm');
    expect(playing).toMatch(/<Button variant="ghost" size="sm" onClick=\{restart\} title=\{t\("Simulator\.restartTooltip"\)\} icon=\{<IconRestart size=\{16\} \/>\}>/);
    expect(idle).toContain("<Segmented label={t(\"SiteRedesign.studio.speed\")}");
    expect(idle).toContain('<div className="col-start-1 row-start-1 flex items-center gap-1.5">');
    expect(idle).toContain('{t("Simulator.startSimulator")}');
    expect(idle).toContain('{t("Simulator.restartSimulation")}');
    expect(bar).toMatch(/data-word-steady \/\* --- transport-words --- \(Link copied! is shorter in every language\) \*\/>/);
    expect(sim).toContain("useTransportWords(transportRef);");
    const fast = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/sections/FastExportSection.tsx"), "utf8");
    expect(fast).toContain("<span className={labelClassName} data-word={labelWord");
    // the bar is as tall with the speeds as without them, live and in the skeleton (both use .studio-transport)
    const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toMatch(/\.studio-transport \{\s*display: flex;\s*min-height: 59px;/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.studio-transport \{\s*min-height: 71px;/);
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/simulator/studio/StudioSkeleton.tsx"), "utf8")).toContain('<div className="studio-transport">');
  });

  it("Link copied! is no longer than Copy share link in any language (the share button's words never need a new fit)", () => {
    for (const l of ["en", "pl", "es"]) {
      const m = JSON.parse(fs.readFileSync(path.join(process.cwd(), `messages/${l}.json`), "utf8"));
      expect(m.Simulator.shareLinkCopied.length, l).toBeLessThan(m.Simulator.shareLink.length);
    }
  });
});
