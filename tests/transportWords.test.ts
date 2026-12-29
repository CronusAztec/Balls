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
import { EXPORT_DETAIL, ROOM_OFF, RUN_ROOM, TRANSPORT_WORDS, WORD_OFF, fitTransportWords, onOneLine, type TransportWord, type WordBar, type WordLabel } from "@/components/simulator/studio/transportWords";
import { SKELETON_BUTTON_CLASS, SKELETON_TAG_CLASS } from "@/components/simulator/studio/StudioSkeleton"; // --- transport-words --- (round two Z1d)
import { buttonClass } from "@/components/ui/Button";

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
    const bar = sim.slice(sim.indexOf('className="studio-transport'), sim.indexOf("{!wide && afterRun}") /* --- plate-redesign --- (what follows a finished run is placed after the bar by width) */);
    expect(bar.length).toBeGreaterThan(1000);
    for (const word of ["restart", "find", "share"]) expect(bar).toContain(`<span data-word="${word}" className="data-[word-off]:sr-only">`);
    expect(bar).toContain('labelClassName="data-[word-off]:sr-only" labelWord="fast"');
    expect(bar).not.toMatch(/@\[\d+rem\]:(not-sr-only|flex)/);
    expect(sim).toContain("const runPlays = isStarted && !finished;");
    // while a run plays: Pause, Restart, the speeds; otherwise the room, unseen, with Start or Restart Simulation over it
    const playing = bar.slice(bar.indexOf("{runPlays ? ("), bar.indexOf(") : ("));
    // --- plate-redesign --- (from 1024 px the bar's buttons are Button md: Pause's min width is Resume's in the longest language there)
    // (the phone layout: below 1024 px Pause and Resume are their icons, 44 px targets, the words a screen reader's)
    expect(playing).toMatch(/className=\{wide \? "min-w-\[7\.625rem\]" \/\*[^*]*\*\/ : undefined\}/);
    expect(playing).toContain('<span data-bar-word="">{isPaused ? t("Simulator.resume") : t("Simulator.pause")}</span>');
    expect(playing).toContain("<Segmented label={t(\"SiteRedesign.studio.speed\")}");
    const idle = bar.slice(bar.indexOf(") : ("), bar.indexOf('<div className="ml-auto flex items-center gap-1.5">'));
    expect(idle).toContain('<div data-run-room="" className="invisible col-start-1 row-start-1 flex items-center gap-x-3 data-[room-off]:hidden">');
    // (the room is Pause's min width and Restart's without its word: Button sm's px-3 around a 16 px icon, 2.5rem)
    // --- plate-redesign --- (and from 1024 px Pause's 7.625rem; Restart without its word keeps Button sm's 12 px there, in globals.css)
    expect(idle).toMatch(/<span className=\{wide \? "w-\[7\.625rem\]" : "w-\[6\.5rem\]"\} \/>\s*<span className="w-10" \/>/);
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")).toMatch(/\.studio-transport button:has\(\[data-word="restart"\]\[data-word-off\]\) \{\s*padding-inline: 12px;/);
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/ui/Button.tsx"), "utf8")).toContain('sm: "h-8 px-3 text-sm');
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/ui/Button.tsx"), "utf8")).toContain('md: "h-10 px-4 text-md');
    expect(playing).toMatch(/<Button variant="ghost" size=\{barSize\} onClick=\{restart\} title=\{t\("Simulator\.restartTooltip"\)\} icon=\{<IconRestart size=\{16\} \/>\}>/);
    expect(idle).toContain("<Segmented label={t(\"SiteRedesign.studio.speed\")}");
    expect(idle).toContain('<div className="col-start-1 row-start-1 flex items-center gap-1.5">');
    expect(idle).toContain('{t("Simulator.startSimulator")}');
    expect(idle).toContain('{t("Simulator.restartSimulation")}');
    expect(bar).toMatch(/data-word-steady \/\* --- transport-words --- \(Link copied is shorter in every language\) \*\/>/);
    expect(sim).toContain("useTransportWords(transportRef);");
    const fast = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/sections/FastExportSection.tsx"), "utf8");
    expect(fast).toContain("<span className={labelClassName} data-word={labelWord");
    // the bar is as tall with the speeds as without them, live and in the skeleton (both use .studio-transport)
    const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toMatch(/\.studio-transport \{\s*display: flex;\s*min-height: 59px;/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.studio-transport \{\s*min-height: 71px;/);
    expect(fs.readFileSync(path.join(process.cwd(), "src/components/simulator/studio/StudioSkeleton.tsx"), "utf8")).toContain('<div className="studio-transport">');
  });

  // --- transport-words --- (round two Z1d) the studio's skeleton holds the right-hand buttons unseen, as icons (Record Video
  // with its word): the fitter shows a word only while the bar stays on one line, so the skeleton's bar wraps exactly where
  // the studio's does before a run, and a mode without Find holds its room, so it wraps there too
  it("the skeleton's bar (Start and the right-hand buttons as icons) takes as many rows as the studio's before a run, at every width from a phone up, in every language, with Find or its unseen room", () => {
    const icons = (l: Lang): ModelButton[] => [{ w: 42 }, { w: BAR[l].record }, { w: 71 }, { w: 40 }];
    const noFind = (l: Lang): ModelButton[][] => [[{ w: BAR[l].start, room: RUN_ROOM_W }], [{ w: 42 }, ...right(l).slice(1)]];
    const wraps = { one: 0, two: 0 };
    for (const l of LANGS) {
      for (let content = 300; content <= 1400; content += 2) {
        const skeleton = modelBar(content, [[{ w: BAR[l].start }], icons(l)]);
        for (const state of [idle, noFind]) {
          const studio = modelBar(content, state(l));
          fitTransportWords(studio.bar);
          expect(studio.lines(), `${l} ${content} ${state.name}`).toBe(skeleton.lines());
        }
        wraps[skeleton.lines() > 1 ? "two" : "one"]++;
      }
    }
    // (both kinds of bar are met: the phone's wrapped one and the one-line bar of a wider screen)
    expect(wraps.two).toBeGreaterThan(100);
    expect(wraps.one).toBeGreaterThan(1000);
  });

  it("the skeleton holds the studio's right-hand buttons unseen with what sizes them (their boxes, 16 px icons, Record Video's word, the tags), and the studio holds Find's room where there is nothing to find", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    const skeleton = read("src/components/simulator/studio/StudioSkeleton.tsx");
    const sim = read("src/components/simulator/Simulator.tsx");
    const bar = sim.slice(sim.indexOf('className="studio-transport'), sim.indexOf("{!wide && afterRun}") /* --- plate-redesign --- (what follows a finished run is placed after the bar by width) */);
    const right = bar.slice(bar.indexOf('<div className="ml-auto flex items-center gap-1.5">'));
    const held = skeleton.slice(skeleton.indexOf("data-skeleton-buttons"), skeleton.indexOf("{/* the desk's places, empty"));
    expect(held.length).toBeGreaterThan(200);
    expect(skeleton).toContain('<div aria-hidden="true" className="invisible ml-auto flex items-center gap-1.5" data-skeleton-buttons="">');
    // the studio's right-hand group, in its order: Find (secondary), Record Video (secondary, its word, the tag), Fast export
    // (secondary, the tag), Copy share link (ghost), each icon at 16 px; the skeleton's, in the same order, with the boxes
    const order = (src: string, names: (string | RegExp)[]) => names.map((n) => (typeof n === "string" ? src.indexOf(n) : (src.match(n)?.index ?? -1)));
    const studioIcons = order(right, ["<IconTarget size={16} />", "<IconRecord size={16}", "<FastExportButton", "<IconLink size={16} />"]);
    expect(studioIcons.every((at, i) => at > 0 && (i === 0 || at > studioIcons[i - 1])), JSON.stringify(studioIcons)).toBe(true);
    const skeletonBoxes = order(held, [
      "<span className={secondary}>{icon}</span>",
      /<span className=\{secondary\}>\s*\{icon\}\s*<span>\{labels\.record\}<\/span>\s*\{tag\}\s*<\/span>/,
      /<span className=\{secondary\}>\s*\{icon\}\s*\{tag\}\s*<\/span>/,
      "<span className={SKELETON_BUTTON_CLASS}>{icon}</span>",
    ]);
    expect(skeletonBoxes.every((at, i) => at > 0 && (i === 0 || at > skeletonBoxes[i - 1])), JSON.stringify(skeletonBoxes)).toBe(true);
    expect(held.match(/<span className=\{(secondary|SKELETON_BUTTON_CLASS)\}>/g)?.length).toBe(4);
    expect(skeleton).toContain("const secondary = `${SKELETON_BUTTON_CLASS} border`;");
    expect(skeleton).toContain('const icon = <span className="size-4" />;');
    // ... what sizes Button sm (its box, its gap, its type): every class of the skeleton's box is one of the button's, and the
    // border is a secondary button's alone
    const tokens = (cls: string) => cls.split(/\s+/).filter(Boolean);
    for (const variant of ["secondary", "ghost"] as const) for (const c of tokens(SKELETON_BUTTON_CLASS)) expect(tokens(buttonClass({ variant, size: "sm" })), `${variant} ${c}`).toContain(c);
    expect(tokens(buttonClass({ variant: "secondary", size: "sm" }))).toContain("border");
    expect(tokens(buttonClass({ variant: "ghost", size: "sm" }))).not.toContain("border");
    for (const c of ["inline-flex", "h-8", "px-3", "gap-2", "text-sm", "font-medium", "whitespace-nowrap", "[@media(pointer:coarse)]:min-h-11"]) expect(tokens(SKELETON_BUTTON_CLASS), c).toContain(c);
    // --- plate-redesign --- the bar's buttons take one size from the page: sm, the skeleton's, below 1024 px, and md (40 px)
    // from 1024 px, where the bar is one line that never wraps and the fast export's button is told the same size
    expect(sim).toContain('const barSize = wide ? "md" : "sm";');
    expect(sim).toContain('const wide = useMediaQuery("(min-width: 1024px)");');
    expect(right).toMatch(/<Button variant="secondary" size=\{barSize\} onClick=\{isSearching \? cancelFinder : runFinder\}/);
    // (the phone layout: the solid button follows the state at every width, so Stop is the one solid button below 1024 px too)
    expect(right).toMatch(/<Button\s+variant=\{isRecording \? "primary" \/\*[^*]*\*\/ : "secondary"\}\s+size=\{barSize\}/);
    expect(right).toContain("<span data-word-wide=\"record\">{isRecording ? t(\"Controls.stopExport\") : t(\"Controls.recordVideo\")}</span>");
    expect(right).toMatch(/<Button variant="secondary" size=\{barSize\} onClick=\{\(\) => void copyShareLink\(\)\}/);
    // (the phone layout: no tag drawn on the bar at any width; the foot line says it in words, and the name keeps them)
    expect(right).toMatch(/<FastExportButton \{\.\.\.fastExportPanel\} size=\{barSize\} badge=\{false\}/);
    const fast = read("src/components/simulator/sections/FastExportSection.tsx");
    expect(fast).toMatch(/<div\s+className="flex items-center"\s+data-fast-export=/);
    expect(fast).toMatch(/className=\{buttonClass\(\{ variant: "secondary", size \}\)\}>\s*<IconBolt size=\{16\} \/>/);
    expect(fast).toMatch(/labelWord, size = "sm", badge = true \}/);
    // the tag's box: what sizes WatermarkBadge's compact tag (its border and padding, an 11 px drop, nothing else in its flow)
    const badge = read("src/components/billing/WatermarkBadge.tsx");
    const badgeClass = badge.match(/"(inline-flex shrink-0 items-center [^"]+)"/)?.[1] ?? "";
    for (const c of tokens(SKELETON_TAG_CLASS)) expect(tokens(badgeClass), c).toContain(c);
    expect(tokens(SKELETON_TAG_CLASS)).toEqual(["inline-flex", "shrink-0", "border", "px-1"]);
    expect(badge).toContain("<IconWatermark size={11} />");
    expect(badge).toMatch(/\{!compact && <span aria-hidden="true">\{t\("tag"\)\}<\/span>\}\s*<span className="sr-only">/);
    // (none where the browser holds a licence: the studio shows none while it checks it, and none for Pro)
    expect(skeleton).toMatch(/<span className=\{`\$\{SKELETON_TAG_CLASS\} group-data-\[licensed\]:hidden`\}>\s*<span className="size-\[11px\]" \/>/);
    expect(skeleton).toContain('<div className="studio-main group min-h-[calc(100svh-56px)]" data-studio-skeleton="" aria-busy="true">');
    expect(right.match(/<WatermarkBadge compact/g)?.length).toBe(1);
    expect(fast.match(/<WatermarkBadge compact/g)?.length).toBe(1);
    // Record Video's word, from the same message on the page and in the layout's skeleton
    for (const file of ["src/app/[locale]/simulator/page.tsx", "src/app/[locale]/simulator/layout.tsx"]) expect(read(file), file).toContain('record: t("Controls.recordVideo")');
    // the studio: Find, or its room unseen (its box and its icon), never nothing
    expect(right).toMatch(/\{finderShown \? \(\s*<Button variant="secondary" size=\{barSize\}/);
    expect(right).toMatch(/\) : \([\s\S]*?<span aria-hidden="true" data-find-room="" className=\{buttonClass\(\{ variant: "secondary", size: barSize, className: "invisible" \}\)\}>\s*<IconTarget size=\{16\} \/>\s*<\/span>\s*\)\}/);
    expect(right).not.toContain("{finderShown && (");
    // the first group is as tall as the speeds' row (38 px, 50 px on a touch screen), in the studio and the skeleton
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.studio-transport > :first-child \{\s*min-height: 38px;\s*\}\s*@media \(pointer: coarse\) \{\s*\.studio-transport > :first-child \{\s*min-height: 50px;/);
    expect(skeleton).toMatch(/<div className="studio-transport">\s*\{\/\*[^*]*\*\/\}\s*<div className="flex items-center">\s*<button type="button" disabled/);
    expect(bar).toMatch(/^className="studio-transport @container"[^>]*>\s*\{\/\*[\s\S]*?\*\/\}\s*\{runPlays \? \(\s*<>\s*<div className="flex items-center gap-1\.5">/);
    expect(bar).toMatch(/\) : \(\s*<div className="grid items-center">/);
  });

  // --- steady-desk --- (round five S3.2) While Find searches before a run, Start left the bar: a phone's bar lost its first row
  // (123 px to 71 px at 390 × 844, Find 55 px higher, in en, pl and es), and a phone held sideways gave the freed room to the
  // other buttons' words (Find 95 to 140 px to the left at 844 × 390). Start's room now stays, unseen: a span in Start's cell
  // with Start's own box, icon and words, so the bar a search shows is the bar that stood there before it
  it("while Find searches before a run the idle block holds Start's room unseen (a span with Start's box, icon and words, never a button), so the bar keeps its lines and its words", () => {
    const sim = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    const bar = sim.slice(sim.indexOf('className="studio-transport'), sim.indexOf("{!wide && afterRun}") /* --- plate-redesign --- (what follows a finished run is placed after the bar by width) */);
    const idleBlock = bar.slice(bar.indexOf(") : ("), bar.indexOf('<div className="ml-auto flex items-center gap-1.5">'));
    // Start itself: before a run, outside a search; its room: before a run, during one. One or the other, never both
    const start = /\{!isStarted && !isSearching && \(\s*<Button variant="primary" size=\{barSize\} onClick=\{start\} icon=\{<IconPlay size=\{16\} \/>\}>\s*<span data-start-word="">\{t\("Simulator\.startSimulator"\)\}<\/span>\s*<\/Button>\s*\)\}/;
    const room = /\{!isStarted && isSearching && \(\s*<span aria-hidden="true" data-start-room="" className=\{buttonClass\(\{ variant: "primary", size: barSize, className: "invisible" \}\)\}>\s*<IconPlay size=\{16\} \/>\s*<span data-start-word="">\{t\("Simulator\.startSimulator"\)\}<\/span>\s*<\/span>\s*\)\}/;
    expect(idleBlock).toMatch(start);
    expect(idleBlock).toMatch(room);
    // in Start's cell (the grid's first), after Start and before Restart Simulation, the run's room and Find's room
    const at = (needle: string | RegExp) => (typeof needle === "string" ? bar.indexOf(needle) : (bar.match(needle)?.index ?? -1));
    const order = [at('<div className="col-start-1 row-start-1 flex items-center gap-1.5">'), at(start), at(room), at("{isStarted && finished && !isRecording && ("), at('<div data-run-room=""'), at('data-find-room=""')];
    expect(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), JSON.stringify(order)).toBe(true);
    // never a button, and the one room of its kind: no press, no focus and no key reaches it
    expect(sim.match(/data-start-room/g)?.length).toBe(1);
    expect(sim).not.toMatch(/<(Button|button)\b[^>]*data-start-room/);
    // the room is Start's box: the primary sm button's classes, plus invisible (visibility, so it keeps its room)
    const tokens = (cls: string) => cls.split(/\s+/).filter(Boolean);
    const held = tokens(buttonClass({ variant: "primary", size: "sm", className: "invisible" }));
    for (const c of tokens(buttonClass({ variant: "primary", size: "sm" }))) expect(held, c).toContain(c);
    expect(held).toContain("invisible");
    // the space bar starts nothing while a search runs (the page's own key handler: as the Start button would)
    expect(sim).toContain("else if (!isSearching && !isRecording) start().catch(() => undefined);");
    // The model: a searching bar with Start's room is the idle bar (the same box and words), at every width and in every
    // language. Without it (the first group empty) the bar had fewer lines on a phone and other words on a wider bar
    const searching = (l: Lang): ModelButton[][] => idle(l);
    const startGone = (l: Lang): ModelButton[][] => [[], right(l)];
    const moved = { lines: 0, words: 0 };
    for (const l of LANGS) {
      for (let content = 300; content <= 1400; content += 2) {
        const before = modelBar(content, idle(l));
        const during = modelBar(content, searching(l));
        const was = modelBar(content, startGone(l));
        const words = fitTransportWords(before.bar);
        expect(fitTransportWords(during.bar), `${l} ${content}`).toEqual(words);
        expect(during.lines(), `${l} ${content}`).toBe(before.lines());
        expect(during.rightGroupWidth(), `${l} ${content}`).toBe(before.rightGroupWidth());
        const wasWords = fitTransportWords(was.bar);
        if (was.lines() !== before.lines()) moved.lines++;
        else if (wasWords.join() !== words.join()) moved.words++;
      }
    }
    expect(moved.lines).toBeGreaterThan(50);
    expect(moved.words).toBeGreaterThan(50);
  });

  // --- plate-redesign --- from 1024 px the bar never wraps: a running export's readout ran on under the settings panel, Cancel
  // with it. The widths are the browser's at 1280 px while a run plays (the readout: icon, percentage and Cancel, 40 px high)
  it("a running export on the one-line bar: icon, percentage and Cancel always stay, the track and the frame count come back where they fit, and Record Video gives way last", () => {
    const part = (adds: number) => {
      const attrs = new Map<string, string>();
      return { adds, on: () => !attrs.has(WORD_OFF), getAttribute: (n: string) => attrs.get(n) ?? null, setAttribute: (n: string, v: string) => void attrs.set(n, v), removeAttribute: (n: string) => void attrs.delete(n) };
    };
    const model = (content: number, state: "running" | "idle") => {
      const label = part(184);
      const track = part(72);
      const record = part(96);
      const share = part(99);
      const room = part(RUN_ROOM_W - 160);
      const roomOn = () => room.getAttribute(ROOM_OFF) === null;
      const shareWord = Object.assign(share, { getAttribute: (n: string) => (n === "data-word" ? "share" : null) });
      const width = () => 160 + (roomOn() ? room.adds : 0) + 12 + 42 + 6 + 42 + (record.on() ? record.adds : 0) + 6 + 130 + (label.on() ? label.adds : 0) + (track.on() ? track.adds : 0) + 6 + 40 + (share.on() ? share.adds : 0);
      const bar: WordBar = {
        get scrollWidth() {
          return Math.max(content, width());
        },
        clientWidth: content,
        children: [{ getBoundingClientRect: () => ({ top: 0, bottom: 40 }) }],
        querySelector: (sel) => (sel === '[data-fast-export="running"]' ? (state === "running" ? {} : null) : sel === '[data-word-wide="record"]' ? record : sel === `[${RUN_ROOM}]` ? room : null),
        querySelectorAll: (sel) => (sel === `[${EXPORT_DETAIL}]` ? [label, track] : [shareWord]),
      };
      return { bar, width, label, track, record, share, roomOn };
    };
    const seen = new Set<string>();
    for (let content = 444; content <= 1200; content += 4) {
      const m = model(content, "running");
      fitTransportWords(m.bar, true);
      expect(m.width(), `${content}`).toBeLessThanOrEqual(content + 1);
      expect(m.roomOn(), `${content}`).toBe(false);
      if (!m.record.on()) expect(content, "Record Video goes only where the bare readout does not fit beside it").toBeLessThan(540);
      seen.add([m.record.on() && "record", m.track.on() && "track", m.label.on() && "label"].filter(Boolean).join());
    }
    for (const state of ["track", "record", "record,track", "record,track,label"]) expect([...seen], state).toContain(state);
    // the export over: Record Video has its words again; and the bar that wraps or scrolls (a phone) keeps its whole readout
    const m = model(480, "running");
    fitTransportWords(m.bar, true);
    expect(m.record.on()).toBe(false);
    fitTransportWords(m.bar);
    expect([m.record.on(), m.label.on(), m.track.on()]).toEqual([true, true, true]);
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    // the readout's parts are marked in the page, and its ticking words never make a new fit
    const fast = read("src/components/simulator/sections/FastExportSection.tsx");
    expect(fast.match(/data-export-detail=""/g)?.length).toBe(2);
    expect(fast).toMatch(/pl-2\.5 pr-1[^\n]*data-word-steady/);
    expect(read("src/app/globals.css")).toMatch(/\.studio-transport \[data-word-wide\]\[data-word-off\] \{\s*position: absolute;/);
  });

  // --- plate-redesign --- 1024 px, a tablet held sideways: Copy share link stood 28 to 39 px past the bar, under the panel
  it("a running export at 1024 px: the waiting run's speeds go where Record Video's icon is not enough, and come back when it ends", () => {
    const part = (adds: number) => {
      const attrs = new Set<string>();
      return { width: () => (attrs.size ? 0 : adds), on: () => !attrs.size, getAttribute: () => null, setAttribute: (n: string) => void attrs.add(n), removeAttribute: (n: string) => void attrs.delete(n) };
    };
    // (Spanish: Reanudar, Restart, the gaps, Find, the readout, the share icon; its record word, its speeds, its track)
    const model = (content: number) => {
      const [record, speeds, track] = [part(96), part(140), part(72)];
      const state = { exporting: true };
      const bar: WordBar = {
        get scrollWidth() {
          return Math.max(content, 499 + record.width() + speeds.width() + track.width());
        },
        clientWidth: content,
        children: [{ getBoundingClientRect: () => ({ top: 0, bottom: 40 }) }],
        querySelector: (sel) => (sel === '[data-fast-export="running"]' ? (state.exporting ? {} : null) : sel === '[data-word-wide="record"]' ? record : sel === ".stage-speeds" ? speeds : null),
        querySelectorAll: (sel) => (sel === `[${EXPORT_DETAIL}]` ? [track] : []),
      };
      return { bar, state, record, speeds, track };
    };
    const narrow = model(600);
    fitTransportWords(narrow.bar, true);
    expect(narrow.bar.scrollWidth).toBe(600);
    expect([narrow.record.on(), narrow.speeds.on(), narrow.track.on()]).toEqual([false, false, true]);
    narrow.state.exporting = false;
    fitTransportWords(narrow.bar, true);
    expect(narrow.speeds.on()).toBe(true);
    const laptop = model(712);
    fitTransportWords(laptop.bar, true);
    expect(laptop.speeds.on(), "from 1280 px the speeds stay").toBe(true);
    expect(fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")).toMatch(/\.studio-transport \.stage-speeds\[data-room-off\] \{\s*display: none;/);
  });

  it("Link copied is no longer than Copy share link in any language (the share button's words never need a new fit)", () => {
    for (const l of ["en", "pl", "es"]) {
      const m = JSON.parse(fs.readFileSync(path.join(process.cwd(), `messages/${l}.json`), "utf8"));
      expect(m.Simulator.shareLinkCopied.length, l).toBeLessThan(m.Simulator.shareLink.length);
    }
  });
});
