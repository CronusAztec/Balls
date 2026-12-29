import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { modeNeighbours, modesOnShelf } from "@/lib/siteDesign";
import { RECENT_MODES_KEY } from "@/lib/modeRecent";
import { moveRunClock, runClockSec, stepToMode, writeRunClock } from "@/components/simulator/studio/StageStrip";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- run-end-next --- (round three S2.1) A finished run leads to the next mode, and its end is said once. The run-end card
 * offers Next mode: <name>, the step the stage strip's right arrow takes (stepToMode); the card's length line is no live
 * region any more, the page's always-mounted run-status region says it; and a run that plays hands the keyboard focus to
 * Pause when the button that started it went with its state (--- run-focus ---). The browser side is in the smoke suite's
 * studio-basics block.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const LOCALES = { en, pl, es } as const;
type Messages = { Modes: Record<string, { name: string }>; Simulator: Record<string, string>; SiteRedesign: { studio: Record<string, string> } };
const messages = (locale: keyof typeof LOCALES) => LOCALES[locale] as unknown as Messages;

describe("the next mode a finished run leads to", () => {
  it("exists for every mode of the wall: another mode of the wall, with a name in the three languages", () => {
    const wall = modesOnShelf("all");
    // the wall holds every mode there is, so every finished run has a Next mode button
    expect([...wall].sort()).toEqual([...MODE_IDS].sort());
    for (const mode of wall) {
      const next = modeNeighbours(mode)?.next;
      expect(next, mode).toBeDefined();
      expect(next, mode).not.toBe(mode);
      expect(wall, mode).toContain(next);
      for (const locale of Object.keys(LOCALES) as (keyof typeof LOCALES)[]) expect(messages(locale).Modes[next as ModeId]?.name?.length ?? 0, `${locale} ${next}`).toBeGreaterThan(0);
    }
    // pressing it over and over walks the whole wall and comes back: no mode is a dead end
    const seen: ModeId[] = [];
    for (let at: ModeId = wall[0]; !seen.includes(at); at = modeNeighbours(at)!.next) seen.push(at);
    expect(seen).toEqual(wall);
    // (the plan's proof run: a finished Land Claim leads to Race)
    expect(modeNeighbours("landClaim")?.next).toBe("race");
  });

  it("has its words in the three languages: the strip's own label, the mode's name last", () => {
    for (const locale of Object.keys(LOCALES) as (keyof typeof LOCALES)[]) {
      const label = messages(locale).SiteRedesign.studio.nextMode;
      expect(label, locale).toMatch(/^[^{}]+: \{name\}$/);
      expect(messages(locale).Simulator.runOver, locale).toContain("{seconds}");
    }
  });
});

describe("stepToMode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("remembers the mode left and the mode picked, then sends the event a mode card sends", () => {
    const store = new Map<string, string>();
    const sent: unknown[] = [];
    vi.stubGlobal("window", {
      localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) },
      dispatchEvent: (e: Event) => {
        sent.push([e.type, (e as CustomEvent<unknown>).detail, store.get(RECENT_MODES_KEY)]); // (the pick is stored before the event goes)
        return true;
      },
    });
    stepToMode("race", "landClaim");
    expect(sent).toEqual([["jumpingballslive:select-mode", "race", JSON.stringify(["race", "landClaim"])]]);
    // without a mode to leave (no panel around the stage) the event still goes, and nothing is stored
    store.clear();
    stepToMode("maze", null);
    expect(sent[1]).toEqual(["jumpingballslive:select-mode", "maze", undefined]);
  });

  it("is the one step of the strip's arrows and of the card: no second sender in either file", () => {
    const strip = read("src/components/simulator/studio/StageStrip.tsx");
    expect(strip).toContain("export function stepToMode(to: ModeId, from: ModeId | null): void {");
    expect(strip.match(/jumpingballslive:select-mode/g) ?? []).toHaveLength(1);
    expect(strip.match(/rememberRecentMode\(/g) ?? []).toHaveLength(1);
    expect(strip).toContain("const step = (to: ModeId) => stepToMode(to, mode);");
    expect(strip).toMatch(/onClick=\{\(\) => step\(near\.prev\)\}/);
    expect(strip).toMatch(/onClick=\{\(\) => step\(near\.next\)\}/);
    const card = read("src/components/simulator/studio/RunEndCard.tsx");
    expect(card).not.toMatch(/select-mode|rememberRecentMode|dispatchEvent/);
  });
});

describe("the run-end card", () => {
  const card = read("src/components/simulator/studio/RunEndCard.tsx");

  it("offers Next mode with stepToMode, reading the mode from the panel's context (the page passes it nothing new)", () => {
    expect(card).toContain('import { StageModeContext, stepToMode } from "./StageStrip";');
    expect(card).toContain("const mode = useContext(StageModeContext);");
    expect(card).toContain("const next = mode ? (modeNeighbours(mode)?.next ?? null) : null;");
    expect(card).toContain('const nextLabel = next ? studio("nextMode", { name: modes(`${next}.name`) }) : "";');
    expect(card).toMatch(/\{next && mode && \(\s*<Button variant="ghost" size="sm" onClick=\{\(\) => stepToMode\(next, mode\)\}/);
    expect(card).toContain('data-testid="run-end-next"');
    // the page's call hands the card what it did before: no mode, no next (--- daily-panel --- and, 1.21.1, the daily challenge it ended)
    const sim = read("src/components/simulator/Simulator.tsx");
    const call = sim.slice(sim.indexOf("<RunEndCard"), sim.indexOf("/>", sim.indexOf("<RunEndCard")));
    expect(call.match(/\b(\w+)=\{/g)).toEqual(["seconds={", "pinned={", "exportDisabled={", "onExport={", "onCopyLink={", "onNewRun={", "daily={"]);
  });

  it("never widens the page: the button asks for no more than the card's width and its words end in an ellipsis, whole in its title", () => {
    const button = card.slice(card.indexOf("{next && mode && ("), card.indexOf('data-testid="run-end-next"'));
    expect(button).toContain("title={nextLabel}");
    expect(button).toContain('className={cx("max-w-full min-w-0", pinned && "@max-[26rem]:max-w-max @max-[26rem]:flex-[1_1_9rem]")}');
    const words = card.slice(card.indexOf('<span className="truncate '), card.indexOf("{nextLabel}</span>"));
    expect(words.length).toBeGreaterThan(20);
    // on a phone, beside New run (a pinned run), it shares that button's row (from 9rem of room) instead of adding a fourth
    // row of buttons, and its words may take two lines there before they are cut: never more
    expect(words).toContain("@max-[26rem]:line-clamp-2");
    expect(words).toContain("@max-[26rem]:whitespace-normal");
    expect(words).not.toMatch(/line-clamp-(?!2\b)|whitespace-(?!normal\b)/);
    // the row of buttons may be narrower than its words, so a button in it can shrink
    expect(card).toContain('<div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto">');
    // (Button keeps its words on one line: without the ellipsis the longest label would push the page sideways)
    expect(read("src/components/ui/Button.tsx")).toContain("whitespace-nowrap");
    // it comes last, after New run
    expect(card.indexOf('{t("newRun")}')).toBeLessThan(card.indexOf('data-testid="run-end-next"'));
    expect(card.indexOf('{t("newRun")}')).toBeGreaterThan(card.indexOf('{t("copyRunLink")}'));
  });

  it("is no live region: its visible Run over line stays, and nothing in it has a role or is live", () => {
    expect(card).toContain('<span className="num">{t("runOver", { seconds: seconds.toFixed(1) })}</span>');
    expect(card).not.toMatch(/role=|aria-live|aria-atomic/);
  });

  // --- run-end-next --- (S2 review) the taller card scrolled a finished run's strip under the sticky header on a laptop
  // --- run-end-dock --- (round four S2.1) and on a phone it scrolled the stage 60 px and still ended under the tab rail: there
  // the run's end is a dock fixed above the rail, and the page never moves
  it("never moves the page in the sheet's layout (the dock), and beside the stage moves it no further than keeps the stage frame under the header", () => {
    // --- plate-redesign --- (the phone layout) the dock at every width below 1024 px, the two layouts of Controls.tsx: the
    // sheet layout (a phone or a tablet held upright, a window under 768 px taller than 500 px) and the sideways one
    const query = "(max-width: 1023.98px) and (orientation: portrait), (max-width: 767.98px) and (min-height: 500.02px), (max-width: 559.98px)";
    expect(read("src/components/simulator/Controls.tsx")).toContain(`const phone = useMediaQuery("${query}");`);
    expect(card).toContain('const narrow = useMediaQuery("(max-width: 1023.98px)");');
    // ...and a phone held sideways has the dock too, as a column of icons in the bar's own column (it lay over the whole
    // sticky bar there: the bar is beside the frame now, and nothing lies over the end banner)
    expect(read("src/components/simulator/Controls.tsx")).toContain('const side = useMediaQuery("(min-width: 768px) and (max-width: 1023.98px) and (orientation: landscape), (min-width: 560px) and (max-width: 1023.98px) and (orientation: landscape) and (max-height: 500px)");');
    expect(card).toContain("const dock = narrow;");
    // the dock scrolls nothing: the effect stops there, before any measure
    expect(card).toContain("if (!el || dock) return;");
    expect(card.indexOf("if (!el || dock) return;")).toBeLessThan(card.indexOf("window.scrollBy("));
    // beside the stage only the fold counts, and the page moves at most as far as keeps the stage frame's top at or below
    // the sticky header's bottom (round three, fix: a scroll took a 360 × 740 phone's stage 54 px under it; at 844 × 390 the
    // card scrolled the canvas's top to -131)
    expect(card).toContain("const over = el.getBoundingClientRect().bottom - window.innerHeight;");
    expect(card).toContain("if (over <= 0) return;");
    expect(card).toContain('const frame = document.querySelector(".stage-frame")?.getBoundingClientRect().top;');
    expect(card).toContain('const room = frame === undefined ? over : Math.max(0, frame - (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0));');
    expect(card).toContain("window.scrollBy({ top: Math.min(over, room), behavior });");
    expect(card).not.toContain("scrollIntoView(");
    expect(card.match(/window\.scrollBy\(/g)).toHaveLength(1);
    expect(card).not.toMatch(/scrollTo\(|scrollTop\s*=/);
    expect(card).toContain("scroll-mb-[calc(var(--studio-rail-h,0px)+12px)]");
    expect(card).not.toContain("window.innerHeight - 64)");
    // the dock: the card's testids, fixed above the rail under the desk, hidden while the sheet is open, the page's foot
    // as tall as the dock while it shows
    const dock = card.slice(card.indexOf('<div className="run-dock" data-testid="run-end">'));
    expect(dock.length).toBeGreaterThan(200);
    expect(card).toContain("if (!dock)\n");
    expect(card.indexOf("if (!dock)")).toBeLessThan(card.indexOf('<div className="run-dock"'));
    expect(dock).toContain('data-testid="run-end-next"');
    expect(dock).toContain('{verdict("run-dock-verdict")}');
    expect(dock).toContain('aria-label={t("newRun")}');
    const css = read("src/app/globals.css");
    const rule = (selector: string) => css.slice(css.indexOf(`  ${selector} {`), css.indexOf("}", css.indexOf(`  ${selector} {`)));
    expect(rule(".run-dock")).toContain("position: fixed;");
    expect(rule(".run-dock")).toContain("bottom: var(--studio-rail-h);");
    expect(rule(".run-dock")).toContain("z-index: 25;");
    expect(rule(".studio-sheet-open .run-dock")).toContain("display: none;");
    expect(rule(".studio-main:has(.studio:not(.studio-sheet-open) .run-dock)")).toContain("padding-bottom: var(--run-dock-h);");
    expect(rule(".run-dock")).toContain("height: var(--run-dock-h);");
    // --- plate-redesign --- (the phone layout) on the sheet layout the dock lies over the bar's second row, which is as tall
    // as the dock in every state, so the page's foot is the rail's alone; on the sideways one it is a column beside the frame
    const sheetLayout = css.slice(css.indexOf("  /* --- plate-redesign --- the sheet layout */"), css.indexOf("  /* --- plate-redesign --- the sideways layout */"));
    expect(sheetLayout).toMatch(/\.studio-main:has\(\.studio:not\(\.studio-sheet-open\) \.run-dock\) \{\s*padding-bottom: var\(--studio-rail-h\);/);
    expect(sheetLayout).toMatch(/\.studio-transport > :is\(\.studio-footline, \.stage-speeds\) \{[^}]*height: 52px;/);
    expect(css).toMatch(/\.studio-main \{\s*--run-dock-h: 52px;/);
    const sidewaysLayout = css.slice(css.indexOf("  /* --- plate-redesign --- the sideways layout */"));
    expect(sidewaysLayout).toMatch(/\.run-dock \{\s*position: absolute;[^}]*flex-direction: column;/);
  });
});

describe("the page's run-status region and the focus of a run that plays", () => {
  const sim = read("src/components/simulator/Simulator.tsx");

  it("is always on the page, beside the made clip's region and outside the stage frame, and says the card's line only while the card shows", () => {
    const region = '<p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="run-status">';
    expect(sim.split(region)).toHaveLength(2);
    const at = sim.indexOf(region);
    const clipAt = sim.indexOf("<MakeClipStatus made=");
    const frameAt = sim.indexOf('className="stage-frame');
    expect(clipAt).toBeGreaterThan(0);
    expect(at).toBeGreaterThan(clipAt);
    expect(at).toBeLessThan(frameAt);
    // nothing but its comment between the two regions: it is no branch of a condition
    expect(sim.slice(sim.indexOf("/>", clipAt) + 2, at).replace(/\{\/\*[^]*?\*\/\}/g, "").trim()).toBe("");
    expect(sim.slice(at + region.length, sim.indexOf("</p>", at)).trim()).toBe("{runStatusWords}");
    // its words: the card's own line, under the card's own condition, otherwise nothing (--- run-verdict --- round four M3.3: the
    // line ends with the title of the verdict the canvas drew when there is one, tests/labGame.test.ts)
    expect(sim).toContain('const runStatusWords = isStarted && finished && !isRecording && runEnd ? (runVerdict ? said("Simulator.runOverVerdict", { seconds: runEnd.seconds.toFixed(1), verdict: runVerdict }) : said("Simulator.runOver", { seconds: runEnd.seconds.toFixed(1) })) : "";');
    expect(sim).toMatch(/\{isStarted && finished && !isRecording && runEnd && \(\s*<RunEndCard/);
    // the made clip's region is still the one MakeClipStatus owns
    expect(read("src/components/simulator/studio/MakeClipButton.tsx")).toContain('<p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="make-clip-status">');
  });

  it("counts a focus in the run-end card as the bar's, and gives a lost one to Pause once the run plays, without scrolling", () => {
    expect(sim).toContain(`const inBar = (e: Event) => e.target instanceof Node && (!!transportRef.current?.contains(e.target) || (e.target instanceof Element && !!e.target.closest('[data-testid="run-end"]')));`);
    const effect = sim.slice(sim.indexOf("if (!runPlays || !transportFocused.current) return;"), sim.indexOf("}, [runPlays]);"));
    expect(effect.length).toBeGreaterThan(50);
    expect(effect).toContain("const lost = !active || active === document.body || !active.isConnected;");
    expect(effect).toContain("if (lost) pauseButtonRef.current?.focus({ preventScroll: true });");
    // Pause is the button the ref is on, and the finish still hands the focus to Restart Simulation
    expect(sim).toMatch(/<Button ref=\{pauseButtonRef[^>]*?onClick=\{\(\) => setIsPaused\(\(p\) => !p\)\}/);
    expect(sim).toContain("if (lost) restartButtonRef.current?.focus({ preventScroll: true });");
    // Space on a focused button is the browser's press of it, so Pause toggles once (the page's shortcut stands back)
    expect(sim).toContain("if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || pressesItself(e.target) || document.querySelector(\"dialog[open]\")) return;");
  });
});

// --- run-clock-end --- (round four follow-ups, D) The stage clock stops at the second the run ended on. The engine steps on
// while a mode holds its verdict on the stage, and the 100 ms timer wrote the time played until the hold was over: Land
// Claim's card look at 4x read about 28 s over a run-end card that said "Run over · 16.1s". The clock now shows the engine's
// own end from the step it finished on, the number the card reads. The browser side is in the smoke suite's run-end-dock block.
describe("the stage clock at a run's end (run-clock-end)", () => {
  const sim = read("src/components/simulator/Simulator.tsx");

  it("shows the time played while the run plays and the engine's own end from the step it finished on", () => {
    // no end yet (the engine's -1): the time played
    expect(runClockSec(12300, -1)).toBe(12.3);
    expect(runClockSec(0, -1)).toBe(0);
    // an end, read on the step it came: the two agree
    expect(runClockSec(16100, 16100)).toBe(16.1);
    // an end with a later time played (the hold, or the end screen left open): the end, whatever was played since
    expect(runClockSec(27800, 16100)).toBe(16.1);
    expect(runClockSec(3600000, 16100)).toBe(16.1);
    // an end at 0 is an end (a run over on its first step), not "no end"
    expect(runClockSec(5000, 0)).toBe(0);
    // the card's own reading of the same engine, to the tenth both show
    const card = (elapsedMs: number, at: number) => (at >= 0 ? at : elapsedMs) / 1000;
    for (const [elapsed, at] of [[27800, 16133.28], [16133.28, 16133.28], [9000, -1], [64000.0001, 63999.9]]) expect(runClockSec(elapsed, at).toFixed(1)).toBe(card(elapsed, at).toFixed(1));
  });

  // --- plate-redesign --- from 1024 px the clock is the notes column's, below it the stage row's: a paused or finished run writes
  // no more, so the clock that takes over must get the second the other one showed
  it("goes over to the clock of the other layout, with the mark of a clip that has ended", () => {
    const clock = () => {
      const button = { past: false, toggleAttribute: (_: string, on: boolean) => (button.past = on) };
      return { textContent: "0.0s", closest: () => button, button } as unknown as HTMLElement & { button: { past: boolean } };
    };
    const [wide, narrow, untouched] = [clock(), clock(), clock()];
    writeRunClock(wide, 31.25, 30);
    moveRunClock(wide, narrow, 30);
    expect([narrow.textContent, narrow.button.past]).toEqual([wide.textContent, true]);
    moveRunClock(untouched, narrow, 30); // (a clock nothing was written into yet has no second to hand on)
    expect(narrow.textContent).toBe(wide.textContent);
    expect(sim).toContain("if (from && to && from !== to) moveRunClock(from, to, clockClipSec);");
  });

  it("is what the page writes: the timer and the write at the end go through it, and the card reads the same engine", () => {
    const from = sim.indexOf("// Elapsed time readout (written directly to the DOM to avoid re-renders).");
    const effect = sim.slice(from, sim.indexOf("// Keyboard shortcuts: Space = pause/resume, R = restart."));
    expect(from).toBeGreaterThan(0);
    expect(effect.length).toBeGreaterThan(200);
    // one writer: the engine's end once it is over (both conditions of the engine's own runOver), one arena only
    expect(effect).toContain("const endMs = engine.isSimulationFinished() && s.arenaCount <= 1 ? engine.getFinishedAtMs() : -1;");
    expect(effect.split("writeRunClock(el, runClockSec(engine.getElapsedMs(), endMs), s.recordingDuration);")).toHaveLength(2);
    // the timer and the end are its only two callers; the end's comes before the effect leaves a finished run alone
    expect(effect.split("write(")).toHaveLength(3);
    const atEnd = effect.indexOf("if (isStarted && finished) write(true);");
    const leaves = effect.indexOf("if (!isStarted || isPaused || finished) return;");
    const timer = effect.indexOf("const id = setInterval(() => write(false), 100);");
    expect(atEnd).toBeGreaterThan(0);
    expect(leaves).toBeGreaterThan(atEnd);
    expect(timer).toBeGreaterThan(leaves);
    // (a split-screen race has no one end: the write at the end leaves its clock as the last tick wrote it)
    expect(effect).toContain("if (atEnd && endMs < 0) return;");
    // nothing in it writes the time played past the end any more, and it reads the arena count anew
    expect(effect).not.toMatch(/writeRunClock\([^;]*getElapsedMs\(\) \/ 1000/);
    expect(effect).toContain("}, [isStarted, isPaused, finished, s.recordingDuration, s.arenaCount]);");
    // the run-end card's seconds: the same engine's end, as it was
    expect(sim).toContain("const at = engine.getFinishedAtMs();");
    expect(sim).toContain("setRunEnd({ seconds: (at >= 0 ? at : engine.getElapsedMs()) / 1000,");
    expect(read("src/components/simulator/studio/StageStrip.tsx")).toContain("return (finishedAtMs >= 0 ? finishedAtMs : elapsedMs) / 1000;");
  });
});
