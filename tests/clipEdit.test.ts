// --- clip-editor --- The post-export cut (lib/clipEdit): the spec and its storage, the output timeline, the crop and the
// frame compositor – which stamps every frame with the run's seal, last.
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { CARD_FADE_SEC, CLIP_EDIT_OUTPUT, CLIP_EDIT_RANGES, CLIP_EDIT_STORAGE_KEY, CLIP_EDIT_TEXT_MAX, DEFAULT_CLIP_EDIT, TEXT_MAX_SHARE, TEXT_MIN_SCALE, audioGainAt, cardAlphaAt, clipTimeline, cropRect, editFileName, fitClipEdit, fitTextLines, hookLayout, loadClipEdit, localClipEdit, parseClipEdit, saveClipEdit, sourceTimeAt, type ClipEditSpec } from "@/lib/clipEdit/spec";
import { burnedBadgeBox, burnedBadgeShows, drawEditFrame, fanMadeLine, fanMadeMode } from "@/lib/clipEdit/draw";
import { BADGE_HEIGHT, BADGE_INSET, safeZone } from "@/lib/watermark/layout";
import { ClipEditOpenError, ClipEditSeekError, clipEditErrorKey, cutAudio, liveProgress, openSourceVideo, seekVideo } from "@/lib/clipEdit/render";
import { composeCutSpec, cutFileSpec, cutFileTrim, editCutJobId, isCutJob, libraryEditOpen, refitClipEdit, type LibraryEditItem } from "@/lib/clipEdit/propose";
import { beatsOfExport, cutProblems, endingPlace, endingSecOf, hasCutRule, keepEnding, openingCut, rememberedEdit, ruleCut, ruleCutParts, wholeLoopExport, type ClipBeats } from "@/lib/clipEdit/propose"; // --- cut-keeps-ending ---
import { hasStoredClipEdit } from "@/lib/clipEdit/spec"; // --- cut-keeps-ending --- (review fix)
import { offerPublishClip, publishLibraryOf, resetPublishClips } from "@/lib/publish/clips";
import { FastRenderUnsupportedError, pickExportFormat } from "@/lib/recording/fastRender";
import { sealWatermark } from "@/lib/watermark/seal";
import { fakeCanvas, fakeDocument, type FakeCall } from "./fakeCanvas";
import ClipEditorDialog, { type ClipEditorSource } from "@/components/simulator/clipEditor/ClipEditorDialog";
import { CLIP_CARD_TOP_SEC, CLIP_EDIT_FRAME_CEILING, clipEditTrack } from "@/lib/clipEdit/spec"; // --- review fix (unlimited-sizes) ---
import { UnlimitedProvider } from "@/components/simulator/unlimitedSlider"; // --- review fix (unlimited-sizes) ---
import { EXPORT_FRAME_CEILING } from "@/lib/uncap"; // --- review fix (unlimited-sizes) ---
import { UNLIMITED_SLIDER_CEILING, hasWideTrack, sliderCeiling } from "@/lib/unlimited"; // --- review fix (unlimited-sizes) ---
import { setDesktopExportCodec } from "@/lib/desktop/gpuEncode";
import { renderClipEdit } from "@/lib/clipEdit/render";

(globalThis as { React?: unknown }).React = React; // (vitest compiles .tsx with the classic JSX runtime)

const ROOT = path.join(__dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");

/** --- clip-a11y --- The Clip editor as the server renders it in `locale` (no effects run: the source is not opened yet). */
const renderEditor = (locale: "en" | "pl", source: ClipEditorSource, initialSpec?: Partial<ClipEditSpec>) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: JSON.parse(read(`messages/${locale}.json`)), timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>,
      createElement(ClipEditorDialog, { source, onClose: () => {}, initialSpec }),
    ),
  );
/** A rendered element's opening tag by its `data-testid`, and one of its attributes (as the browser reads it). */
const tagOf = (html: string, testId: string) => html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? "";
const attrOf = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

describe("the clip edit spec", () => {
  it("defaults, floors and trims whatever it is given, and never caps a number at its slider's end (uncap-all)", () => {
    expect(parseClipEdit(null)).toEqual(DEFAULT_CLIP_EDIT);
    const s = parseClipEdit({ startSec: -4, lengthSec: 999, zoom: "1.5", hook: "x".repeat(100), url: 7, cardSec: 2 });
    expect(s.startSec).toBe(0);
    expect(s.lengthSec).toBe(999);
    expect(parseClipEdit({ zoom: 0.2, lengthSec: 1 })).toMatchObject({ zoom: 1, lengthSec: 3 });
    expect(s.zoom).toBe(1.5);
    expect(s.hook).toHaveLength(60);
    expect(s.url).toBe(DEFAULT_CLIP_EDIT.url);
    expect(s.cardSec).toBe(2);
  });

  it("fits the cut to the source: it starts a second before the end at the latest and never runs past it", () => {
    const d = DEFAULT_CLIP_EDIT;
    expect(fitClipEdit(d, 23)).toEqual(d);
    expect(fitClipEdit({ ...d, startSec: 30 }, 23)).toMatchObject({ startSec: 22, lengthSec: 1 });
    expect(fitClipEdit({ ...d, startSec: 3, lengthSec: 11 }, 8)).toMatchObject({ startSec: 3, lengthSec: 5 });
    expect(fitClipEdit(d, NaN)).toEqual(d);
  });

  it("round-trips through storage and survives junk there", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(loadClipEdit(storage)).toEqual(DEFAULT_CLIP_EDIT);
    saveClipEdit({ ...DEFAULT_CLIP_EDIT, hook: "Red or blue?", zoom: 1.4 }, storage);
    expect(store.has(CLIP_EDIT_STORAGE_KEY)).toBe(true);
    expect(loadClipEdit(storage)).toMatchObject({ hook: "Red or blue?", zoom: 1.4 });
    store.set(CLIP_EDIT_STORAGE_KEY, "{nope");
    expect(loadClipEdit(storage)).toEqual(DEFAULT_CLIP_EDIT);
  });

  // --- clip-locale --- a first cut's hook is in the page's language; what the user stored wins over it
  it("starts a first cut with the hook in the page's language, and keeps what the user stored", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const pl = localClipEdit("Czy ucieknie?");
    expect(pl).toEqual({ ...DEFAULT_CLIP_EDIT, hook: "Czy ucieknie?" });
    expect(localClipEdit("")).toEqual(DEFAULT_CLIP_EDIT);
    expect(localClipEdit("y".repeat(99)).hook).toHaveLength(CLIP_EDIT_TEXT_MAX);
    expect(loadClipEdit(storage, pl).hook).toBe("Czy ucieknie?");
    expect(loadClipEdit(null, pl).hook).toBe("Czy ucieknie?");
    store.set(CLIP_EDIT_STORAGE_KEY, "{nope");
    expect(loadClipEdit(storage, pl).hook).toBe("Czy ucieknie?");
    saveClipEdit({ ...DEFAULT_CLIP_EDIT, hook: "" }, storage); // no hook is a choice: it stays empty
    expect(loadClipEdit(storage, pl).hook).toBe("");
    // a stored spec of an older build without a hook takes the page's one too
    store.set(CLIP_EDIT_STORAGE_KEY, JSON.stringify({ zoom: 1.4 }));
    expect(loadClipEdit(storage, pl)).toMatchObject({ zoom: 1.4, hook: "Czy ucieknie?" });
    for (const loc of ["en", "es", "pl"]) {
      const ideas = (JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: { ideas: { escape: string } } }).ClipEditor.ideas;
      expect(localClipEdit(ideas.escape).hook, loc).toBe(ideas.escape);
    }
    expect((JSON.parse(read("messages/en.json")) as { ClipEditor: { ideas: { escape: string } } }).ClipEditor.ideas.escape).toBe(DEFAULT_CLIP_EDIT.hook);
    // the dialog and the AI's cuts start from it; the Library's "Suggest with AI" hands the dialog's own spec as the base
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/const defaults = localClipEdit\(t\("ideas\.escape"\)\);\s+return parseClipEdit\(\{ \.\.\.loadClipEdit\(undefined, defaults\), \.\.\.initialSpec \}, defaults\);/);
    const section = read("src/components/simulator/sections/DesktopSection.tsx");
    expect(section).toMatch(/const base = loadClipEdit\(undefined, localClipEdit\(editor\("ideas\.escape"\)\)\);/);
    expect(section).not.toMatch(/loadClipEdit\(\)/);
    expect(section).toMatch(/suggestCut\(bridge, [^\n]*parseClipEdit\(input\.current\)/);
  });

  it("names the file after its source", () => {
    expect(editFileName("jumpingballslive-export.mp4")).toBe("jumpingballslive-export-tiktok.mp4");
    expect(editFileName("clip.webm", "webm")).toBe("clip-tiktok.webm");
    // a TikTok render is already named so: its cut is "-cut", never "-tiktok-tiktok"
    expect(editFileName("Pip-tiktok.mp4")).toBe("Pip-tiktok-cut.mp4");
    expect(editFileName("")).toBe("jumpingballslive-clip-tiktok.mp4");
  });
});

describe("the output timeline", () => {
  const spec = { ...DEFAULT_CLIP_EDIT, startSec: 3, lengthSec: 11, cardSec: 1.5 };
  const tl = clipTimeline(spec, 30);

  it("is the action then the card, the fade over the action's last moments", () => {
    expect(tl).toMatchObject({ actionSec: 11, cardSec: 1.5, totalSec: 12.5, frames: 375 });
    expect(tl.fadeStartSec).toBeCloseTo(11 - CARD_FADE_SEC);
    expect(cardAlphaAt(tl, 0)).toBe(0);
    expect(cardAlphaAt(tl, 10.5)).toBe(0);
    expect(cardAlphaAt(tl, 11 - CARD_FADE_SEC / 2)).toBeCloseTo(0.5);
    expect(cardAlphaAt(tl, 11)).toBe(1);
    expect(cardAlphaAt(tl, 12.4)).toBe(1);
  });

  it("has no card and no fade when the card is off", () => {
    const none = clipTimeline({ ...spec, cardSec: 0 }, 30);
    expect(none).toMatchObject({ totalSec: 11, fadeStartSec: 11, frames: 330 });
    expect(cardAlphaAt(none, 10.99)).toBe(0);
  });

  it("plays the source from the start of the cut and holds its last frame under the card", () => {
    expect(sourceTimeAt(spec, 0)).toBe(3);
    expect(sourceTimeAt(spec, 5)).toBe(8);
    expect(sourceTimeAt(spec, 12)).toBe(14);
  });

  it("fades the sound out under the end of the action and keeps the card silent", () => {
    expect(audioGainAt(tl, 0)).toBe(1);
    expect(audioGainAt(tl, 10)).toBe(1);
    expect(audioGainAt(tl, 10.7)).toBeCloseTo(0.5);
    expect(audioGainAt(tl, 11)).toBe(0);
    expect(audioGainAt(tl, 12)).toBe(0);
  });

  it("cuts the decoded sound at the start of the cut and pads it under the card", () => {
    const rate = 100;
    const src = new Float32Array(30 * rate).fill(0.5);
    const decoded = { numberOfChannels: 1, getChannelData: () => src } as unknown as AudioBuffer;
    const out = cutAudio(decoded, spec, tl, rate);
    expect(out).toHaveLength(2);
    expect(out[0]).toHaveLength(1250);
    expect(out[0][0]).toBe(0.5);
    expect(out[1][500]).toBe(0.5);
    expect(out[0][1099]).toBeLessThan(0.05);
    expect(out[0][1200]).toBe(0);
    // a source without sound gives silence of the right length
    expect(cutAudio(null, spec, tl, rate)[0]).toHaveLength(1250);
  });
});

describe("the frame geometry", () => {
  it("crops the centred 9:16 window of the source and shrinks it by the zoom", () => {
    const whole = cropRect(1080, 1920, 1);
    expect(whole).toEqual({ sx: 0, sy: 0, sw: 1080, sh: 1920 });
    const landscape = cropRect(1920, 1080, 1);
    expect(landscape.sh).toBe(1080);
    expect(landscape.sw).toBeCloseTo(607.5);
    expect(landscape.sx).toBeCloseTo((1920 - 607.5) / 2);
    const zoomed = cropRect(1080, 1920, 1.25);
    expect(zoomed.sw).toBe(864);
    expect(zoomed.sh).toBe(1536);
    expect(zoomed.sx).toBe(108);
    expect(zoomed.sy).toBe(192);
  });

  it("puts the hook in the top band, under a phone's status bar, the address under it", () => {
    const l = hookLayout();
    expect(l.hookY).toBeGreaterThan(0.08 * CLIP_EDIT_OUTPUT.height);
    expect(l.urlY).toBeGreaterThan(l.hookY + l.hookFont);
    expect(l.hookFont).toBeGreaterThan(l.urlFont);
  });

  // --- clip-fit --- the bot's caption rule: wrap onto the lines allowed, shrink until they fit, squeeze only past the floor
  it("fits text to a width: wraps first, shrinks when the lines run out, never past its floor", () => {
    const measure = (line: string, size: number) => 0.5 * line.length * size;
    expect(fitTextLines("Will it escape?", 78, 888, 2, measure)).toEqual({ lines: ["Will it escape?"], size: 78 });
    const two = fitTextLines("Wait for the very last bounce of all", 78, 888, 2, measure);
    expect(two.size).toBe(78);
    expect(two.lines).toHaveLength(2);
    expect(two.lines.join(" ")).toBe("Wait for the very last bounce of all");
    for (const l of two.lines) expect(measure(l, two.size)).toBeLessThanOrEqual(888);
    const long = "It grows every bounce. Watch it fill the ring. And then some more.";
    const shrunk = fitTextLines(long, 78, 888, 2, measure);
    expect(shrunk.size).toBeLessThan(78);
    expect(shrunk.size).toBeGreaterThanOrEqual(Math.round(TEXT_MIN_SCALE * 78));
    expect(shrunk.lines).toHaveLength(2);
    for (const l of shrunk.lines) expect(measure(l, shrunk.size)).toBeLessThanOrEqual(888);
    // one line allowed (an address): only shrinking; a word wider than the floor allows keeps its words for the squeeze
    const one = fitTextLines("x".repeat(60), 43, 400, 1, measure);
    expect(one).toEqual({ lines: ["x".repeat(60)], size: Math.round(TEXT_MIN_SCALE * 43) });
    expect(fitTextLines("a b c d e f g h", 100, 120, 2, measure).lines.join(" ")).toBe("a b c d e f g h");
    expect(fitTextLines("   ", 78, 888, 2, measure).lines).toEqual([]);
  });
});

describe("the frame compositor", () => {
  afterEach(() => vi.unstubAllGlobals());

  const drawFull = async (tSec: number, spec: ClipEditSpec = DEFAULT_CLIP_EDIT, options: { fanMade?: string | null; cutFile?: boolean; fanMadeBurned?: boolean; source?: { width: number; height: number }; card?: { title: string; note: string } } = {}) => {
    vi.stubGlobal("document", fakeDocument());
    const seal = await sealWatermark();
    const canvas = fakeCanvas(1080, 1920);
    const src = options.source ?? { width: 1080, height: 1920 };
    const source = fakeCanvas(src.width, src.height);
    // every line as drawn: its text, where, the font size it was set at and the squeeze limit it was given
    const lines: { text: string; x: number; y: number; size: number; maxWidth: number | undefined; index: number; alpha: number }[] = [];
    const fill = canvas.ctx.fillText as (...args: unknown[]) => void;
    canvas.ctx.fillText = (...args: unknown[]) => {
      lines.push({ text: String(args[0]), x: Number(args[1]), y: Number(args[2]), size: Number(/(\d+(?:\.\d+)?)px/.exec(canvas.ctx.font)?.[1]), maxWidth: args[3] as number | undefined, index: canvas.ctx.calls.length, alpha: canvas.ctx.globalAlpha });
      fill(...args);
    };
    // --- badge-safe --- every pill and cover as drawn: its box and the fill it was given
    const boxes: { x: number; y: number; w: number; h: number; fill: string; index: number }[] = [];
    const roundRect = canvas.ctx.roundRect as unknown as (...args: unknown[]) => void;
    (canvas.ctx as unknown as { roundRect: (...args: unknown[]) => void }).roundRect = (...args: unknown[]) => {
      const [x, y, w, h] = args.map(Number);
      boxes.push({ x, y, w, h, fill: String(canvas.ctx.fillStyle), index: canvas.ctx.calls.length });
      roundRect(...args);
    };
    const tl = clipTimeline(spec, 30);
    drawEditFrame(canvas.ctx as unknown as CanvasRenderingContext2D, { image: source as unknown as CanvasImageSource, ...src }, 1080, 1920, spec, tl, tSec, options.card ?? { title: "Make your own", note: "free" }, { seal, clipMs: tSec * 1000, fanMade: options.fanMade ?? null, cutFile: options.cutFile, fanMadeBurned: options.fanMadeBurned });
    return { calls: canvas.ctx.calls, lines, boxes };
  };
  const draw = async (tSec: number, spec: ClipEditSpec = DEFAULT_CLIP_EDIT) => (await drawFull(tSec, spec)).calls;
  /** A drawn line's width as the fake canvas measures it (0.56 em a character), squeezed to its limit when it has one. */
  const lineWidth = (l: { text: string; size: number; maxWidth: number | undefined }) => Math.min(0.56 * l.text.length * l.size, l.maxWidth ?? Infinity);
  const inside = (l: { text: string; x: number; size: number; maxWidth: number | undefined }) => l.x - lineWidth(l) / 2 >= 0 && l.x + lineWidth(l) / 2 <= 1080;
  const texts = (calls: FakeCall[]) => calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
  const sourceDraw = (calls: FakeCall[]) => calls.find((c) => c.name === "drawImage" && (c.args[0] as { width?: number }).width === 1080);

  it("draws the zoomed window of the source over the whole frame, then the hook and the address", async () => {
    const calls = await draw(2);
    const d = sourceDraw(calls);
    expect(d?.args.slice(1)).toEqual([108, 192, 864, 1536, 0, 0, 1080, 1920]);
    expect(texts(calls)).toContain("Will it escape?");
    expect(texts(calls)).toContain(DEFAULT_CLIP_EDIT.url);
    expect(texts(calls)).not.toContain("Make your own");
  });

  it("shows the end card after the action, the address on it", async () => {
    const calls = await draw(DEFAULT_CLIP_EDIT.lengthSec + 0.5);
    expect(texts(calls)).toContain("Make your own");
    expect(texts(calls).filter((x) => x === DEFAULT_CLIP_EDIT.url)).toHaveLength(2);
  });

  it("draws nothing at the top when the hook and the address are empty", async () => {
    const calls = await draw(1, { ...DEFAULT_CLIP_EDIT, hook: "  ", url: "" });
    expect(texts(calls).filter((x) => !/jumpingballslive/i.test(x))).toEqual([]);
  });

  // --- clip-fit --- the AI's cuts take the plan's hook (up to 60 characters): a recipe hook of 46 is twice the frame on one line at 78 px
  it("keeps a long hook inside the frame: two lines at most, shrunk to fit, the pill around them", async () => {
    const hook = "It grows every bounce. Watch it fill the ring.";
    expect(hook).toHaveLength(46);
    const { calls, lines } = await drawFull(2, { ...DEFAULT_CLIP_EDIT, hook });
    const hookLines = lines.filter((l) => hook.includes(l.text) && l.text !== DEFAULT_CLIP_EDIT.url);
    expect(hookLines.length).toBeGreaterThanOrEqual(1);
    expect(hookLines.length).toBeLessThanOrEqual(2);
    expect(hookLines.map((l) => l.text).join(" ")).toBe(hook);
    for (const l of hookLines) {
      expect(inside(l), l.text).toBe(true);
      expect(lineWidth(l)).toBeLessThanOrEqual(TEXT_MAX_SHARE * 1080);
      expect(l.size).toBeLessThanOrEqual(hookLayout().hookFont);
      expect(l.size).toBeGreaterThanOrEqual(Math.round(TEXT_MIN_SCALE * hookLayout().hookFont));
    }
    if (hookLines.length === 2) expect(hookLines[1].y).toBeGreaterThan(hookLines[0].y + hookLines[0].size);
    // the pill holds the lines and stays inside the frame; the address pill goes under it
    const boxes = calls.filter((c) => c.name === "roundRect").map((c) => c.args as number[]);
    expect(boxes.length).toBeGreaterThanOrEqual(2);
    for (const [x, , w] of boxes) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(1080);
    }
    const [hx, hy, hw, hh] = boxes[0];
    for (const l of hookLines) {
      expect(l.x - lineWidth(l) / 2).toBeGreaterThanOrEqual(hx);
      expect(l.x + lineWidth(l) / 2).toBeLessThanOrEqual(hx + hw);
      expect(l.y).toBeGreaterThan(hy);
      expect(l.y).toBeLessThan(hy + hh);
    }
    expect(boxes[1][1]).toBeGreaterThanOrEqual(hy + hh);
    // the default hook and the Polish idea the editor offers: one line each, the Polish one inside the frame too
    for (const short of ["Will it escape?", "Poczekaj na ostatnie odbicie"]) {
      const drawn = (await drawFull(2, { ...DEFAULT_CLIP_EDIT, hook: short })).lines.filter((l) => short.includes(l.text));
      expect(drawn.map((l) => l.text).join(" ")).toBe(short);
      for (const l of drawn) expect(inside(l), short).toBe(true);
    }
    expect((await drawFull(2, { ...DEFAULT_CLIP_EDIT, hook: "Will it escape?" })).lines.find((l) => l.text === "Will it escape?")?.size).toBe(hookLayout().hookFont);
  });

  it("keeps a long address inside the frame, at the top and on the end card, and the card's own words too", async () => {
    const url = "a-very-long-channel-name-for-ball-videos.example.com/watch";
    const top = (await drawFull(2, { ...DEFAULT_CLIP_EDIT, url })).lines.filter((l) => l.text === url);
    expect(top).toHaveLength(1);
    expect(inside(top[0])).toBe(true);
    const card = { title: "Zrób własną symulację i wrzuć ją na swój kanał", note: "za darmo, w przeglądarce, bez konta i bez instalowania czegokolwiek na komputerze" };
    const end = (await drawFull(DEFAULT_CLIP_EDIT.lengthSec + 0.5, { ...DEFAULT_CLIP_EDIT, url }, { card })).lines;
    for (const text of [url, card.title, card.note]) {
      const l = end.filter((x) => x.text === text);
      expect(l.length, text).toBeGreaterThanOrEqual(1);
      for (const x of l) expect(inside(x), text).toBe(true);
    }
  });

  // --- legal-audit --- main's permanent fan-made badge: the crop-in cuts it away (a 1920×1080 export at the default zoom keeps
  // rows 108 to 972, the badge sits at about 1025) and the card covers it, so a Fight League cut draws it again
  it("draws a Fight League source's fan-made badge again, over the card too, before the watermark", async () => {
    const badge = "Fan-made parody. Not affiliated.";
    expect(fanMadeLine("fightLeague", badge)).toBe(badge);
    for (const mode of ["classic", "glass", "", null, undefined]) expect(fanMadeLine(mode, badge), String(mode)).toBeNull();
    expect(fanMadeLine("fightLeague", " ")).toBeNull();
    expect(fanMadeMode("fightLeague")).toBe(true);
    for (const mode of ["classic", "", null, undefined]) expect(fanMadeMode(mode), String(mode)).toBe(false);
    const landscape = { width: 1920, height: 1080 };
    const crop = cropRect(landscape.width, landscape.height, DEFAULT_CLIP_EDIT.zoom);
    expect(crop.sy + crop.sh).toBeLessThan(landscape.height * (1 - BADGE_INSET - BADGE_HEIGHT / 2)); // the source's own badge is cut away
    for (const t of [2, DEFAULT_CLIP_EDIT.lengthSec - CARD_FADE_SEC / 2, DEFAULT_CLIP_EDIT.lengthSec + 0.5]) {
      const { calls, lines } = await drawFull(t, DEFAULT_CLIP_EDIT, { fanMade: badge, source: landscape });
      const drawn = lines.filter((l) => l.text === badge);
      expect(drawn, `t=${t}`).toHaveLength(1);
      const b = drawn[0];
      expect(inside(b)).toBe(true);
      // where the simulator puts it: centred in the watermark strip at the bottom of the frame's square, 1.6 % of its side
      expect(b.x).toBe(540);
      expect(b.y).toBeCloseTo(420 + 1080 * (1 - BADGE_INSET - BADGE_HEIGHT / 2), 0);
      expect(b.size).toBe(Math.round(0.016 * 1080));
      // after the card's words (when the card shows), before the watermark's stamp
      const note = lines.find((l) => l.text === "free");
      if (note) expect(b.index).toBeGreaterThan(note.index);
      const stamp = calls.findIndex((c, i) => i > b.index && c.name === "drawImage");
      expect(stamp, `t=${t}`).toBeGreaterThan(b.index);
    }
    // any other mode's cut has no badge
    expect((await drawFull(2, DEFAULT_CLIP_EDIT, { source: landscape })).lines.some((l) => l.text === badge)).toBe(false);
  });

  it("is handed the badge by every caller: the editor and the queue's cut, from the source's mode", () => {
    const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const draw = strip(read("src/lib/clipEdit/draw.ts"));
    // drawn after the card, then the stamp last
    expect(draw.indexOf("if (mark.fanMade && badgeAlpha > 0)")).toBeGreaterThan(draw.indexOf("cardAlphaAt(timeline, tSec)"));
    expect(draw.indexOf("if (mark.fanMade && badgeAlpha > 0)")).toBeLessThan(draw.indexOf("stampFrame(ctx, mark.seal"));
    const render = strip(read("src/lib/clipEdit/render.ts"));
    expect(render).toMatch(/fanMade: string \| null;/);
    for (const c of render.match(/drawEditFrame\([^;]*\);/g) ?? []) expect(c).toMatch(/\{ seal, clipMs: t \* 1000, fanMade: options\.fanMade, cutFile: options\.cutFile === true, fanMadeBurned: options\.fanMadeBurned === true \}/);
    const dialog = strip(read("src/components/simulator/clipEditor/ClipEditorDialog.tsx"));
    // (--- badge-once --- whether the source's own badge is still whole is decided frame by frame in draw.ts, a cut file's too)
    expect(dialog).toMatch(/const fanMade = fanMadeLine\(source\.mode, fl\("canvasFanMade"\)\);/);
    expect(dialog).toMatch(/const cutFile = source\.cutFile === true;/);
    expect(dialog).toMatch(/renderClipEdit\(\{ source: source\.blob, spec: fitted, card, fanMade, cutFile,/);
    expect(dialog).toMatch(/useTranslations\("FightLeague"\)/);
    for (const c of dialog.match(/drawEditFrame\([^;]*\);/g) ?? []) expect(c).toMatch(/fanMade, cutFile, fanMadeBurned \}\);$/);
    // --- badge-safe --- the editor trusts the burned badge only for a file known to carry it; the queue's cut is of its own fast export
    expect(dialog).toMatch(/const fanMadeBurned = source\.fanMadeBurned === true;/);
    expect(dialog).toMatch(/renderClipEdit\(\{ source: source\.blob, spec: fitted, card, fanMade, cutFile, fanMadeBurned,/);
    const queue = strip(read("src/components/simulator/desktop/useRenderQueue.ts"));
    expect(queue).toMatch(/fanMade: fanMadeLine\(job\.settings\.mode, cutDeps\.fanMade\), fanMadeBurned: true\s*,/);
    expect(strip(read("src/components/simulator/sections/DesktopSection.tsx"))).toMatch(/fanMade: fl\("canvasFanMade"\)/);
    // every renderClipEdit call in the site hands it over
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk(path.join(ROOT, "src"));
    let calls = 0;
    for (const f of files) {
      const src = strip(fs.readFileSync(f, "utf8"));
      for (const c of src.match(/renderClipEdit\(\{[^;]*\}\)/g) ?? []) {
        calls++;
        expect(c, path.relative(ROOT, f)).toMatch(/\bfanMade\b/);
      }
    }
    expect(calls).toBe(2);
  });

  // --- badge-once --- a portrait export's own badge is the one badge while it stays inside the platforms' safe zone (it lands
  // at 960 + 485 × zoom, above the bottom fifth up to a crop-in of about 16 %): no second one on the action, one that fades in
  // over the card as it covers the first. --- badge-safe --- Only for a file known to carry it (fanMadeBurned).
  it("draws no second badge while a 1080 × 1920 Fight League source's own stays in the safe zone, and one over the card", async () => {
    const badge = "Fan-made parody. Not affiliated.";
    const portrait = { width: 1080, height: 1920 };
    const spec: ClipEditSpec = { ...DEFAULT_CLIP_EDIT, zoom: 1.15 };
    // where the crop-in puts the burned one: 960 + 485 × 1.15 ≈ 1518, above the safe zone's bottom at 1536
    const crop = cropRect(portrait.width, portrait.height, spec.zoom);
    const burned = ((420 + 1080 * (1 - BADGE_INSET - BADGE_HEIGHT / 2) - crop.sy) * 1920) / crop.sh;
    expect(burned).toBeCloseTo(1518, 0);
    expect(safeZone(1080, 1920).y + safeZone(1080, 1920).height).toBeCloseTo(1536, 5);
    for (const zoom of [1, 1.1, 1.15]) expect(burnedBadgeShows(portrait, zoom, 1080, 1920), String(zoom)).toBe(true);
    for (const zoom of [1.2, 1.25, 1.4, 1.6, 1.97, 2]) expect(burnedBadgeShows(portrait, zoom, 1080, 1920), String(zoom)).toBe(false);
    // a landscape export's lands near the frame's bottom edge at any crop-in
    for (const zoom of [1, 1.08, 1.15]) expect(burnedBadgeShows({ width: 1920, height: 1080 }, zoom, 1080, 1920), String(zoom)).toBe(false);
    // the action: the burned badge is the one badge (nothing is drawn over it, nothing covers it)
    for (const t of [0, 2, spec.lengthSec - CARD_FADE_SEC - 0.05]) {
      const { lines, boxes } = await drawFull(t, spec, { fanMade: badge, fanMadeBurned: true });
      expect(lines.filter((l) => l.text === badge), `t=${t}`).toHaveLength(0);
      expect(boxes.filter((b) => b.y > 1300), `t=${t}`).toHaveLength(0);
    }
    // the card's fade: drawn as strongly as the card covers the burned one, then fully on the card
    const fade = (await drawFull(spec.lengthSec - CARD_FADE_SEC / 2, spec, { fanMade: badge, fanMadeBurned: true })).lines.filter((l) => l.text === badge);
    expect(fade).toHaveLength(1);
    expect(fade[0].alpha).toBeCloseTo(0.5, 5);
    const onCard = (await drawFull(spec.lengthSec + 0.5, spec, { fanMade: badge, fanMadeBurned: true })).lines;
    const drawn = onCard.filter((l) => l.text === badge);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].alpha).toBe(1);
    expect(drawn[0].index).toBeGreaterThan(onCard.find((l) => l.text === "Make your own")!.index);
    // past the frame's edge (the full crop-in) it is drawn again on every frame
    const full = { ...spec, zoom: CLIP_EDIT_RANGES.zoom.max };
    const zoomed = (await drawFull(2, full, { fanMade: badge, fanMadeBurned: true })).lines.filter((l) => l.text === badge);
    expect(zoomed).toHaveLength(1);
    expect(zoomed[0].alpha).toBe(1);
  });

  // --- badge-safe --- the AI's crop-ins (15 to 60 %) and the editor's default 25 % push a portrait export's burned badge under
  // the caption TikTok, Reels and Shorts lay over the bottom fifth, and a landscape export's sits there at any crop-in: the
  // badge is drawn at its fixed spot inside the safe zone, and the burned one, still in the frame, goes under a dark pill
  it("always shows the one fan-made badge inside the safe zone, the burned one covered where it is pushed under the caption", async () => {
    const badge = "Fan-made parody. Not affiliated.";
    const safe = safeZone(1080, 1920);
    const cases: [{ width: number; height: number }, number, number][] = [
      [{ width: 1080, height: 1920 }, 1.25, 1566],
      [{ width: 1080, height: 1920 }, 1.6, 1736],
      [{ width: 1920, height: 1080 }, 1, 1822],
    ];
    for (const [source, zoom, burnedY] of cases) {
      const label = `${source.width}x${source.height} at ${zoom}`;
      const box = burnedBadgeBox(source, zoom, 1080, 1920)!;
      expect(box.cy, label).toBeCloseTo(burnedY, 0);
      expect(box.cy + box.size / 2, label).toBeGreaterThan(safe.y + safe.height); // under the platforms' caption
      for (const t of [0, 2, DEFAULT_CLIP_EDIT.lengthSec - CARD_FADE_SEC / 2, DEFAULT_CLIP_EDIT.lengthSec + 0.5]) {
        const spec: ClipEditSpec = { ...DEFAULT_CLIP_EDIT, zoom };
        const { lines, boxes } = await drawFull(t, spec, { fanMade: badge, fanMadeBurned: true, source });
        const drawn = lines.filter((l) => l.text === badge);
        expect(drawn, `${label} t=${t}`).toHaveLength(1);
        const b = drawn[0];
        expect(b.alpha, `${label} t=${t}`).toBe(1);
        // the whole line inside the safe zone
        expect(b.y - b.size / 2, `${label} t=${t}`).toBeGreaterThanOrEqual(safe.y);
        expect(b.y + b.size / 2, `${label} t=${t}`).toBeLessThanOrEqual(safe.y + safe.height);
        expect(b.x - lineWidth(b) / 2, `${label} t=${t}`).toBeGreaterThanOrEqual(safe.x);
        expect(b.x + lineWidth(b) / 2, `${label} t=${t}`).toBeLessThanOrEqual(safe.x + safe.width);
        // the burned one under a dark pill: the line's box inside it, drawn over the source and under the hook
        const cover = boxes.find((x) => x.fill === "#0b0b10" && x.y <= box.cy - box.size / 2 && x.y + x.h >= box.cy + box.size / 2);
        expect(cover, `${label} t=${t}`).toBeDefined();
        const line = 0.56 * badge.length * Math.round(box.size);
        expect(cover!.x, `${label} t=${t}`).toBeLessThanOrEqual(box.cx - line / 2);
        expect(cover!.x + cover!.w, `${label} t=${t}`).toBeGreaterThanOrEqual(box.cx + line / 2);
        const hook = lines.find((l) => l.text === "Will it escape?");
        if (hook) expect(cover!.index, `${label} t=${t}`).toBeLessThan(hook.index);
      }
    }
  });

  // --- badge-safe --- a Fight League clip made before the simulator burned the badge in (or a picked file) has none of its own:
  // its cut draws the badge on every frame, whatever the crop-in, and covers nothing
  it("draws the badge on every frame of a file not known to carry it", async () => {
    const badge = "Fan-made parody. Not affiliated.";
    for (const zoom of [1, 1.15, 1.25, 1.6]) {
      for (const t of [0, 2, DEFAULT_CLIP_EDIT.lengthSec + 0.5]) {
        const { lines, boxes } = await drawFull(t, { ...DEFAULT_CLIP_EDIT, zoom }, { fanMade: badge });
        const drawn = lines.filter((l) => l.text === badge);
        expect(drawn, `zoom ${zoom} t=${t}`).toHaveLength(1);
        expect(drawn[0].alpha, `zoom ${zoom} t=${t}`).toBe(1);
        expect(boxes.some((b) => b.fill === "#0b0b10"), `zoom ${zoom} t=${t}`).toBe(false);
      }
    }
    // a cut file not known to carry it: on every frame too, with no crop-in
    const trim: ClipEditSpec = { ...DEFAULT_CLIP_EDIT, startSec: 0, lengthSec: 10, zoom: 1, hook: "", url: "", cardSec: 0 };
    expect((await drawFull(5, trim, { fanMade: badge, cutFile: true })).lines.filter((l) => l.text === badge)).toHaveLength(1);
  });

  // --- cut-reedit --- a cut file's own badge sits wherever its cut put it (lower down and larger after a crop-in), so it is
  // sure to be whole only with no crop-in: then it is the badge, and the drawn one only fades in over a card
  it("draws the badge again on a cut file once a crop-in can push its own out, and over its card", async () => {
    const badge = "Fan-made parody. Not affiliated.";
    const portrait = { width: 1080, height: 1920 };
    expect(burnedBadgeShows(portrait, 1, 1080, 1920, true)).toBe(true); // every pixel of the file, its own badge included
    for (const zoom of [1.05, 1.25, 1.97]) expect(burnedBadgeShows(portrait, zoom, 1080, 1920, true), String(zoom)).toBe(false);
    // a trim of the cut file: no second badge
    const trim: ClipEditSpec = { ...DEFAULT_CLIP_EDIT, startSec: 0, lengthSec: 10, zoom: 1, hook: "", url: "", cardSec: 0 };
    for (const t of [0, 5, 9.9]) expect((await drawFull(t, trim, { fanMade: badge, cutFile: true, fanMadeBurned: true })).lines.some((l) => l.text === badge), `t=${t}`).toBe(false);
    // the card frames of a re-cut cut file carry it, over the card (it fills the frame over the burned one)
    const spec: ClipEditSpec = { ...trim, cardSec: 1.5 };
    expect((await drawFull(5, spec, { fanMade: badge, cutFile: true, fanMadeBurned: true })).lines.some((l) => l.text === badge)).toBe(false);
    for (const t of [10.2, 11]) {
      const { lines } = await drawFull(t, spec, { fanMade: badge, cutFile: true, fanMadeBurned: true });
      const card = lines.find((l) => l.text === "Make your own");
      const drawn = lines.filter((l) => l.text === badge);
      expect(card, `t=${t}`).toBeDefined();
      expect(drawn, `t=${t}`).toHaveLength(1);
      expect(drawn[0].index).toBeGreaterThan(card!.index);
      expect(drawn[0].alpha).toBe(1);
    }
    // any crop-in of the same file: drawn at the fixed spot on every frame, and the file's own one covered wherever this build
    // put it: at the fixed spot of the file's frame (a cut that pushed its source's down) or its source's kept a little lower
    // (a cut of a portrait export at a crop-in of 15 %), both moved down by the new crop-in. One badge, never two.
    const safe = safeZone(1080, 1920);
    for (const zoom of [1.05, 1.1, 1.25, 1.6]) {
      const { lines, boxes } = await drawFull(2, { ...trim, zoom }, { fanMade: badge, cutFile: true, fanMadeBurned: true });
      const drawn = lines.filter((l) => l.text === badge);
      expect(drawn, String(zoom)).toHaveLength(1);
      expect(drawn[0].y, String(zoom)).toBeCloseTo(420 + 1080 * (1 - BADGE_INSET - BADGE_HEIGHT / 2), 0); // the fixed spot
      expect(drawn[0].y + drawn[0].size / 2, String(zoom)).toBeLessThanOrEqual(safe.y + safe.height);
      const covers = boxes.filter((b) => b.fill === "#0b0b10");
      expect(covers, String(zoom)).toHaveLength(1);
      const cover = covers[0];
      expect(cover.index, String(zoom)).toBeLessThan(drawn[0].index);
      for (const own of [burnedBadgeBox(portrait, zoom, 1080, 1920)!, burnedBadgeBox(portrait, 1.15 * zoom, 1080, 1920)!]) {
        const label = `${zoom}: own badge at ${Math.round(own.cy)}`;
        expect(cover.y, label).toBeLessThanOrEqual(own.cy - own.size / 2);
        expect(cover.y + cover.h, label).toBeGreaterThanOrEqual(own.cy + own.size / 2);
        const line = 0.56 * badge.length * own.size;
        expect(cover.x, label).toBeLessThanOrEqual(own.cx - line / 2);
        expect(cover.x + cover.w, label).toBeGreaterThanOrEqual(own.cx + line / 2);
      }
      expect(cover.y + cover.h, String(zoom)).toBeLessThanOrEqual(1920);
    }
    expect(burnedBadgeShows(portrait, 1.15, 1080, 1920)).toBe(true); // that portrait cut did keep its source's badge
  });

  it("stamps the watermark of a free run last, over the card too", async () => {
    const calls = await draw(DEFAULT_CLIP_EDIT.lengthSec + 1);
    const card = calls.findIndex((c) => c.name === "fillText" && c.args[0] === "Make your own");
    const after = calls.slice(card + 1);
    // the mark's tiles and badge draw after the card's words
    expect(after.some((c) => c.name === "drawImage" || c.name === "fillText")).toBe(true);
    const src = read("src/lib/clipEdit/draw.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(src.trimEnd()).toMatch(/stampFrame\(ctx, mark\.seal, \{ width, height, clipMs: mark\.clipMs \}\);\s*\}$/);
  });
});

describe("the editor in the page and in the Windows app", () => {
  it("is opened from the Publish block's clip and from the Library, and the app saves the cut through the bridge", () => {
    const publish = read("src/components/simulator/sections/PublishSection.tsx");
    expect(publish).toMatch(/<ClipEditorDialog source=\{\{ blob: editing\.blob/);
    expect(publish).toContain('data-testid="publish-edit-clip"');
    const library = read("src/components/simulator/desktop/LibraryPanel.tsx");
    expect(library).toMatch(/bridge\.library\.read\(item\.id\)/);
    expect(library).toMatch(/<ClipEditorDialog source=\{editing\.source\}[\s\S]*?desktop=\{\{ bridge/);
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/desktop\.bridge\.render\.save\(\{[^;]*transcode: null/);
    expect(dialog).toMatch(/source: "edit"/);
    // the Windows app's own code draws nothing: the cut is made by the page it serves
    expect(dialog).not.toMatch(/PhysicsEngine|createEngineForSettings/);
  });

  // --- ai-cut --- the dialog opens on the cut it is handed and asks the app's AI for one; only the user's edits are remembered
  it("opens pre-filled, asks the app's AI from inside, and remembers only what the user changed", () => {
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/initialSpec\?: Partial<ClipEditSpec>/);
    expect(dialog).toMatch(/useState<ClipEditSpec>\(\(\) => \{\s+const defaults = localClipEdit\(t\("ideas\.escape"\)\);\s+return parseClipEdit\(\{ \.\.\.loadClipEdit\(undefined, defaults\), \.\.\.initialSpec \}, defaults\);/);
    // the suggest hook on the desktop side: the open source's length and the spec on screen in, a spec and a summary out
    expect(dialog).toMatch(/suggest\?: \(input: \{ durationSec: number; current: ClipEditSpec; request\?: string; signal\?: AbortSignal \}\) => Promise<\{ spec: ClipEditSpec; summary: string \}>/);
    expect(dialog).toMatch(/desktop\?\.suggest && durationSec !== null && \(/);
    expect(dialog).toContain('data-testid="clip-edit-suggest"');
    expect(dialog).toContain('data-testid="clip-edit-suggested"');
    expect(dialog).toMatch(/\{suggesting \? t\("suggesting"\) : t\("suggest"\)\}/);
    // a summary the model left out (normaliseFinal makes it "") says the cut is set, never a bare "AI: "
    expect(dialog).toMatch(/suggestion\.summary\.trim\(\) \? t\("suggested", \{ summary: suggestion\.summary\.trim\(\) \}\) : t\("suggestedPlain"\)/);
    expect(dialog).toMatch(/data-testid="clip-edit-suggested">\s+\{suggestedText\}/);
    expect(dialog).toMatch(/t\("suggestFailed", \{ error \}\)/);
    // the proposal lands through the same floors as the stored spec, and the Render button waits for it
    expect(dialog).toMatch(/setSpec\(parseClipEdit\(proposed\)\)/);
    expect(dialog).toMatch(/const canRender = [^\n]*!suggesting/);
    // persistence moved from "every spec change" into the user's own edits: no effect saves the spec any more
    expect(dialog).not.toMatch(/useEffect\(\(\) => saveClipEdit\(spec\)/);
    expect(dialog).toMatch(/const set = <K extends keyof ClipEditSpec>[\s\S]*?saveClipEdit\(next\);[\s\S]*?setSpec\(next\);/);
    // --- cut-reedit --- a trim of a cut file (its neutral spec: no address, no crop-in) never becomes the user's look
    expect(dialog).toMatch(/if \(!source\.cutFile\) saveClipEdit\(next\);/);
    expect(dialog).not.toMatch(/saveClipEdit\((?!next\))/);
    // closing the dialog drops a proposal still on its way
    expect(dialog).toMatch(/suggestAbortRef\.current\?\.abort\(\)/);
    // the old ids a smoke tool looks for stay
    for (const id of ["clip-edit-render", "clip-edit-hook", "clip-edit-url", "clip-edit-scrub", "clip-edit-done", "clip-edit-error"]) expect(dialog).toContain(`data-testid="${id}"`);
    expect(dialog).toContain("data-clip-editor={render.status}");

    const library = read("src/components/simulator/desktop/LibraryPanel.tsx");
    expect(library).toMatch(/onSuggestCut\?: LibrarySuggestCut/);
    expect(library).toMatch(/export type LibrarySuggestCut = \(item: LibraryItem, input: \{ durationSec: number; current: ClipEditSpec; request\?: string; signal\?: AbortSignal \}\) => Promise<\{ spec: ClipEditSpec; summary: string \}>/);
    // --- cut-reedit --- what it opens comes from libraryEditOpen (its cases are below): the item, the spec, whether it is a bare cut file
    expect(library).toMatch(/const \{ item, spec, cutFile \} = libraryEditOpen\(clicked, items\);/);
    expect(library).toMatch(/bridge\.library\.read\(item\.id\)[\s\S]{0,80}setEditing\(\{ source: \{ blob: file, name: item\.fileName, mode: item\.meta\.mode, seed: item\.meta\.seed, cutFile, fanMadeBurned: item\.meta\.fanMadeBurned === true [^}]*\}, item, spec \}\)/);
    expect(library).toMatch(/<ClipEditorDialog source=\{editing\.source\} initialSpec=\{editing\.spec\}/);
    expect(library).not.toMatch(/initialCut/);
    expect(read("src/lib/clipEdit/propose.ts")).not.toMatch(/url: (cut|fitted)\.url/); // a master's address stays the user's remembered one
    expect(read("src/components/simulator/desktop/useRenderQueue.ts")).toMatch(/queueJobId: `\$\{job\.id\}-cut`/);
    // the AI is asked for a cut of the item opened, never of a bare cut file (it would put a second hook and card on it)
    expect(library).toMatch(/suggest: onSuggestCut && !editing\.source\.cutFile \? \(input\) => onSuggestCut\(editing\.item, input\) : undefined/);
    // the Library's own words are Desktop keys only: the editor's live in ClipEditor
    expect(library).not.toMatch(/t\("suggest/);
  });

  // --- cut-reedit --- a cut file shows its crop-in, hook, address, end card and badge already: the look never goes on it twice
  it("opens a queue cut's master with the cut's spec, and a cut with no master as it is, with nothing added", () => {
    const look = { zoom: 1.25, hook: "Will it escape?", url: "burned.example", cardSec: 1.5 };
    type Item = LibraryEditItem & { id: string };
    const item = (id: string, queueJobId: string | null, durationSec: number | null, cut?: ClipEditSpec, exists = true): Item => ({ id, durationSec, exists, meta: { queueJobId, ...(cut ? { cut } : {}) } });
    // the master carries the plan's proposal; the queue saved the cut with the spec it rendered (refitted to the master's file)
    const proposal: ClipEditSpec = { startSec: 2.4, lengthSec: 10.6, ...look };
    const master = item("m", "job-x", 14.2, proposal);
    const cut = item("c", "job-x-cut", 12.1, { ...proposal });
    const items = [cut, master];
    // a master: its own proposal, the address left to the user's remembered spec
    expect(libraryEditOpen(master, items)).toEqual({ item: master, spec: { startSec: 2.4, lengthSec: 10.6, zoom: 1.25, hook: "Will it escape?", cardSec: 1.5 }, cutFile: false });
    // the queue's cut: its master, with the whole spec the cut was made with (start, length and look), never the burned address
    const opened = libraryEditOpen(cut, items);
    expect(opened.item).toBe(master);
    expect(opened.cutFile).toBe(false);
    expect(opened.spec).toEqual({ startSec: 2.4, lengthSec: 10.6, zoom: 1.25, hook: "Will it escape?", cardSec: 1.5 });
    expect(opened.spec).not.toHaveProperty("url");
    // refitted to the master as the queue refits: a master shorter than the cut's end keeps the length and ends with the file
    const shortMaster = item("m2", "job-y", 12, proposal);
    const shortCut = item("c2", "job-y-cut", 12.1, { ...proposal });
    const refit = refitClipEdit(proposal, 13, 12);
    expect(libraryEditOpen(shortCut, [shortCut, shortMaster]).spec).toEqual({ startSec: refit.startSec, lengthSec: refit.lengthSec, zoom: 1.25, hook: "Will it escape?", cardSec: 1.5 });
    expect(refit).toMatchObject({ startSec: 1.4, lengthSec: 10.6 });
    // a queue cut saved without its spec still opens its master, on the master's own proposal
    expect(libraryEditOpen(item("c3", "job-x-cut", 12.1), items)).toMatchObject({ item: master, spec: { startSec: 2.4 }, cutFile: false });
    // no master to open (the editor's own cut, a master forgotten or whose file is gone): the file as it is, nothing added
    const neutral = { startSec: 0, lengthSec: 12.1, zoom: 1, hook: "", url: "", cardSec: 0 };
    const editorCut = item("e", "edit-abc-cut", 12.1, { ...proposal });
    expect(libraryEditOpen(editorCut, [editorCut, master])).toEqual({ item: editorCut, spec: neutral, cutFile: true });
    expect(libraryEditOpen(cut, [cut])).toEqual({ item: cut, spec: neutral, cutFile: true });
    expect(libraryEditOpen(cut, [cut, { ...master, exists: false }])).toEqual({ item: cut, spec: neutral, cutFile: true });
    // the neutral spec wins over whatever the user remembered: no crop-in, no hook, no address, no card, the whole file
    const remembered = { ...DEFAULT_CLIP_EDIT, url: "mine.example" };
    const spec = parseClipEdit({ ...remembered, ...neutral }, remembered);
    expect(spec).toEqual(neutral);
    expect(fitClipEdit(spec, 12.13)).toMatchObject({ startSec: 0, lengthSec: 12.1 });
    expect(clipTimeline(fitClipEdit(spec, 12.13)).cardSec).toBe(0);
    // a cut file the Library could not measure: the editor's fit to the file it opens keeps the whole of it
    const unmeasured = libraryEditOpen(item("u", "edit-def-cut", null), []);
    expect(unmeasured.cutFile).toBe(true);
    expect(fitClipEdit(parseClipEdit({ ...remembered, ...unmeasured.spec }, remembered), 12.13)).toEqual({ ...neutral, lengthSec: 12.1 });
    // an item with no cut: nothing pre-filled
    expect(libraryEditOpen(item("p", null, 9), [])).toEqual({ item: expect.objectContaining({ id: "p" }), spec: undefined, cutFile: false });
  });

  // --- cut-reedit --- the Publish block's cut (the editor's, the queue's, a Library cut) opens as it is too, and a cut of a
  // Library item is saved under that item's job, so the Library opens the master again and the autopilot sees one video
  it("opens a Publish cut as it is, and saves a Library item's cut under the item's job", () => {
    const blob = new Blob(["x"], { type: "video/mp4" });
    expect(offerPublishClip({ blob, name: "cut", source: "edit" }).cutFile).toBe(true);
    for (const source of ["recording", "fast", "batch", "bot", "file"] as const) expect(offerPublishClip({ blob, name: "c", source }).cutFile, source).toBe(false);
    expect(offerPublishClip({ blob, name: "lib", source: "file", cutFile: true }).cutFile).toBe(true);
    resetPublishClips();
    expect(isCutJob("job-1-cut")).toBe(true);
    for (const job of ["job-1", null, undefined, ""]) expect(isCutJob(job), String(job)).toBe(false);
    expect(cutFileSpec(12.1)).toEqual({ startSec: 0, lengthSec: 12.1, zoom: 1, hook: "", url: "", cardSec: 0 });
    expect(fitClipEdit(parseClipEdit({ ...DEFAULT_CLIP_EDIT, ...cutFileSpec(null) }), 9.5)).toEqual({ startSec: 0, lengthSec: 9.5, zoom: 1, hook: "", url: "", cardSec: 0 });
    const publish = read("src/components/simulator/sections/PublishSection.tsx");
    expect(publish).toMatch(/cutFile: editing\.cutFile, fanMadeBurned: editing\.fanMadeBurned [^}]*\}\} initialSpec=\{editing\.cutFile \? cutFileSpec\(editing\.durationSec\) : undefined\}/);
    expect(read("src/lib/publish/desktopTargets.ts")).toMatch(/cutFile: isCutJob\(meta\.queueJobId\), library, fanMadeBurned: meta\.fanMadeBurned === true [^}]*\}\);/);
    // the job a cut is saved under: a master's `<job>-cut`, a cut's own, else a cut of its own
    expect(editCutJobId("job-1")).toBe("job-1-cut");
    expect(editCutJobId("job-1-cut")).toBe("job-1-cut");
    expect(editCutJobId("edit-abc-cut")).toBe("edit-abc-cut");
    expect(editCutJobId(null, 1_000_000)).toBe(`edit-${(1_000_000).toString(36)}-cut`);
    expect(editCutJobId(undefined)).toMatch(/^edit-[0-9a-z]+-cut$/);
    // the editor's cut of a master opens that master again, with what it was cut with
    type Item = LibraryEditItem & { id: string };
    const spec: ClipEditSpec = { startSec: 1, lengthSec: 9, zoom: 1.25, hook: "Will it escape?", url: "x.example", cardSec: 1 };
    const master: Item = { id: "m", durationSec: 14, exists: true, meta: { queueJobId: "job-1" } };
    const recut: Item = { id: "e", durationSec: 10, exists: true, meta: { queueJobId: editCutJobId(master.meta.queueJobId), cut: spec } };
    expect(libraryEditOpen(recut, [recut, master])).toMatchObject({ item: master, cutFile: false, spec: { startSec: 1, lengthSec: 9, zoom: 1.25 } });
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    // --- cut-reedit --- a master's cut is saved with what it was cut with; a cut file's trim as a cut of its master (below)
    expect(dialog).toMatch(/const parentCut = cutFile \? desktop\.meta\?\.cut : undefined;\s+const cut = !cutFile \? result\.spec : parentCut \? composeCutSpec\(parentCut, result\.spec\) : undefined;/);
    expect(dialog).toMatch(/queueJobId: editCutJobId\(desktop\.meta\?\.queueJobId\), \.\.\.\(cut \? \{ cut \} : \{\}\)/);
    expect(read("src/components/simulator/desktop/LibraryPanel.tsx")).toMatch(/hashtags: editing\.item\.meta\.hashtags, queueJobId: editing\.item\.meta\.queueJobId, cut: editing\.item\.meta\.cut \}/);
    // the Publish block hands no job: its cuts stay their own
    expect(publish).not.toMatch(/queueJobId/);
  });

  // --- cut-reedit --- a trim made in the Publish block (or the Library) of a cut file is measured on that file: it is saved as
  // a cut of the master, so the Library reopens the master on the part the trim kept, with the cut's crop-in, hook and card
  it("saves a trim of a queue cut as a cut of its master, which the Library reopens on the part the trim kept", () => {
    type Item = LibraryEditItem & { id: string };
    const look = { zoom: 1.3, hook: "Will it escape?", url: "x.example", cardSec: 1.5 };
    // the queue cut master job-a (20 s) at 6 s for 10 s; the user trims the cut file (it opens on the neutral spec) to 2 s – 10 s
    const parent: ClipEditSpec = { startSec: 6, lengthSec: 10, ...look };
    const trim = fitClipEdit(parseClipEdit({ ...DEFAULT_CLIP_EDIT, ...cutFileSpec(11.5), startSec: 2, lengthSec: 8 }), 11.5);
    expect(trim).toMatchObject({ startSec: 2, lengthSec: 8, zoom: 1, hook: "", cardSec: 0 });
    const composed = composeCutSpec(parent, trim);
    expect(composed).toEqual({ startSec: 8, lengthSec: 8, ...look });
    // saved under the cut's own job, with that spec: Edit for TikTok in the Library opens the master there, look and all
    const master: Item = { id: "m", durationSec: 20, exists: true, meta: { queueJobId: "job-a" } };
    const trimmed: Item = { id: "t", durationSec: 9.5, exists: true, meta: { queueJobId: editCutJobId("job-a-cut"), cut: composed } };
    expect(trimmed.meta.queueJobId).toBe("job-a-cut");
    expect(libraryEditOpen(trimmed, [trimmed, master])).toEqual({ item: master, cutFile: false, spec: { startSec: 8, lengthSec: 8, zoom: 1.3, hook: "Will it escape?", cardSec: 1.5 } });
    // the trim of a 13.5 s cut (12 s of action and a 1.5 s card) from 2 s to its end keeps the action to its end, not the card
    expect(composeCutSpec({ startSec: 4.5, lengthSec: 12, zoom: 1.25, hook: "Will it escape?", url: "", cardSec: 1.5 }, { startSec: 2, lengthSec: 11.5 })).toEqual({ startSec: 6.5, lengthSec: 10, zoom: 1.25, hook: "Will it escape?", url: "", cardSec: 1.5 });
    // a trim that starts in the card keeps the shortest cut at the action's end; one of the whole file is the cut itself
    expect(composeCutSpec(parent, { startSec: 10.5, lengthSec: 1 })).toMatchObject({ startSec: 13, lengthSec: 3 });
    expect(composeCutSpec(parent, { startSec: 0, lengthSec: 11.5 })).toEqual(parent);
    // a trim of a cut file whose own spec is not known is saved with none: the Library opens the master on its own proposal
    const proposal: ClipEditSpec = { startSec: 2.4, lengthSec: 10.6, ...look };
    const withProposal: Item = { ...master, meta: { queueJobId: "job-a", cut: proposal } };
    const bare: Item = { id: "b", durationSec: 9, exists: true, meta: { queueJobId: "job-a-cut" } };
    expect(libraryEditOpen(bare, [bare, withProposal])).toMatchObject({ item: withProposal, spec: { startSec: 2.4, lengthSec: 10.6 } });
    // every cut offered to the Publish block carries the spec it was cut with (--- insights --- through publishLibraryOf, which
    // keeps a meta's job and spec: the queue's cut, the editor's own cut and a Library clip staged in the block)
    expect(publishLibraryOf({ queueJobId: "job-a-cut", cut: composed })).toEqual({ queueJobId: "job-a-cut", cut: composed });
    expect(read("src/components/simulator/desktop/useRenderQueue.ts")).toMatch(/library: publishLibraryOf\(cutMeta\) /);
    expect(read("src/components/simulator/clipEditor/ClipEditorDialog.tsx")).toContain("library = publishLibraryOf(meta);");
    expect(read("src/lib/publish/desktopTargets.ts")).toContain("const library = publishLibraryOf(meta);");
  });

  // --- badge-safe --- a clip the page made carries the burned badge; a picked file is not known to, unless the Library says so
  it("knows which Publish clips carry the fan-made badge", () => {
    const blob = new Blob(["x"], { type: "video/mp4" });
    for (const source of ["recording", "fast", "batch", "bot", "edit"] as const) expect(offerPublishClip({ blob, name: "c", source }).fanMadeBurned, source).toBe(true);
    expect(offerPublishClip({ blob, name: "f", source: "file" }).fanMadeBurned).toBe(false);
    expect(offerPublishClip({ blob, name: "lib", source: "file", fanMadeBurned: true }).fanMadeBurned).toBe(true);
    resetPublishClips();
    // the queue writes it on a Fight League master (its cut inherits the master's meta) and the editor on a Fight League cut
    const queue = read("src/components/simulator/desktop/useRenderQueue.ts");
    expect(queue).toMatch(/\.\.\.\(fanMadeMode\(job\.settings\.mode\) \? \{ fanMadeBurned: true \} : \{\}\)/);
    expect(queue).toMatch(/const cutMeta: LibraryMeta = \{ \.\.\.meta,/);
    expect(read("src/components/simulator/clipEditor/ClipEditorDialog.tsx")).toMatch(/\.\.\.\(fanMade \? \{ fanMadeBurned: true \} : \{\}\)/);
  });

  // --- ai-cut --- Make videos' two checkboxes explain themselves to a screen reader, not only in a mouse's hover title
  it("gives the AI panel's cut and start checkboxes their tips as accessible descriptions", () => {
    const panel = read("src/components/simulator/desktop/AiPanel.tsx");
    for (const [id, tip, testId] of [["cutTipId", "aiCutTip", "ai-cut"], ["startTipId", "aiStartTip", "ai-start"]] as const) {
      expect(panel).toContain(`const ${id} = useId();`);
      expect(panel).toMatch(new RegExp(`<input type="checkbox"[^\\n]*aria-describedby=\\{${id}\\} data-testid="${testId}" />`));
      // outside the label (inside, the words would join the checkbox's name)
      expect(panel).toMatch(new RegExp(`</label>\\s+(\\{/\\*[^*]*\\*/\\}\\s+)?<span id=\\{${id}\\} className="sr-only">\\s+\\{t\\("${tip}"\\)\\}\\s+</span>`));
    }
  });

  it("has its words in every language", () => {
    const flat = (o: Record<string, unknown>, prefix = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : flat(v as Record<string, unknown>, `${prefix}${k}.`)));
    const keys = (loc: string) => {
      const m = JSON.parse(read(`messages/${loc}.json`)) as Record<string, Record<string, unknown>>;
      return { editor: flat(m.ClipEditor).sort(), publish: [m.Publish.editClip, m.Publish.editClipTip, (m.Publish.sources as Record<string, string>).edit], lib: m.Desktop.libEdit };
    };
    const en = keys("en");
    expect(en.editor.length).toBeGreaterThan(20);
    for (const loc of ["es", "pl"]) {
      const other = keys(loc);
      expect(other.editor).toEqual(en.editor);
      for (const s of [...other.publish, other.lib]) expect(typeof s).toBe("string");
    }
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    const all = new Set(en.editor);
    for (const m of dialog.matchAll(/\bt\("([A-Za-z0-9_.]+)"/g)) expect(all.has(m[1]), m[1]).toBe(true);
    for (const group of ["ideas", "phase"]) expect(en.editor.filter((k) => k.startsWith(`${group}.`)).length).toBeGreaterThan(1);
    // --- ai-cut --- the AI button's words, with their variables, in every language
    for (const loc of ["en", "es", "pl"]) {
      const editor = (JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor;
      for (const key of ["suggest", "suggesting", "suggested", "suggestFailed"]) expect(typeof editor[key], `${loc}.${key}`).toBe("string");
      expect(editor.suggested).toContain("{summary}");
      expect(editor.suggestFailed).toContain("{error}");
    }
  });

  // --- clip-editor --- docs/COPY-STYLE.md: one idea a sentence, rarely over 18 words, at most three things named; Polish
  // calls a hook "haczyk" everywhere (never "hak", a metal hook), Spanish the queue "cola de renderizado"
  it("words the editor and the AI cut the way the copy guide asks, with one term per language", () => {
    type M = { ClipEditor: Record<string, unknown>; Desktop: Record<string, string>; Publish: Record<string, string> };
    const msgs = (loc: string) => JSON.parse(read(`messages/${loc}.json`)) as M;
    for (const loc of ["en", "pl", "es"]) {
      const m = msgs(loc);
      for (const [key, value] of [["ClipEditor.intro", m.ClipEditor.intro as string], ["ClipEditor.cutFileNote", m.ClipEditor.cutFileNote as string], ["Desktop.aiCutTip", m.Desktop.aiCutTip], ["Desktop.aiStartTip", m.Desktop.aiStartTip]] as const) {
        for (const sentence of value.split(/(?<=[.!?])\s+/)) expect(sentence.split(/\s+/).length, `${loc} ${key}: ${sentence}`).toBeLessThanOrEqual(18);
        expect(value, `${loc} ${key}`).not.toMatch(/—| – |;/);
        expect(value.split(",").length, `${loc} ${key}`).toBeLessThanOrEqual(3);
      }
      for (const key of ["aiClipsStarted", "aiClipsQueued", "aiStartedNotice", "aiStartTip"]) expect(m.Desktop[key], `${loc}.${key}`).not.toMatch(/—| – |;/);
    }
    const pl = msgs("pl");
    for (const value of [pl.ClipEditor.hook as string, pl.ClipEditor.url as string, pl.Publish.editClipTip, pl.Desktop.aiCutTip]) expect(value).not.toMatch(/\bhak(iem|a|u)?\b/i);
    expect(pl.ClipEditor.hook).toMatch(/^Haczyk/);
    // the few form's verb agrees with its clips
    expect(pl.Desktop.aiStartedNotice).toMatch(/few \{# klipy od AI trafiły\}/);
    expect(pl.Desktop.aiStartedNotice).not.toMatch(/renderuje się/);
    const es = msgs("es");
    for (const key of ["aiStartTip", "aiClipsStarted", "aiStartedNotice", "aiClipsQueued", "aiQueuedNotice"]) {
      expect(es.Desktop[key], key).toContain("cola de renderizado");
      expect(es.Desktop[key], key).not.toMatch(/cola de render(?!izado)/);
    }
    expect(es.Desktop.aiCutLine).toContain("acercamiento {zoom} %");
    // the editor's slider names the same setting with the same noun (not the View menu's verb "Acercar")
    expect(es.ClipEditor.zoom).toBe("Acercamiento");
    // the hook in each language's own quotes, as the rest of its catalog writes them
    expect(pl.Desktop.aiCutLine).toMatch(/ · „\{hook\}”$/);
    expect(es.Desktop.aiCutLine).toMatch(/ · «\{hook\}»$/);
    for (const m of [pl, es]) expect(m.Desktop.aiCutLine).not.toContain('"');
  });
});

/* ------------------------------------------------------------------ --- clip-locale --- --- clip-a11y --- */

describe("the editor's failures, progress and preview", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // --- clip-locale --- the failures the editor expects are typed, so the page words them in its own language
  it("throws typed errors for a file it cannot open or step through, and names their words", async () => {
    const video = { muted: false, playsInline: false, preload: "", src: "", currentTime: 0, duration: 10, readyState: 4, onerror: null as null | (() => void), onseeked: null as null | (() => void), removeAttribute: () => {}, load: () => {} };
    vi.stubGlobal("document", { createElement: () => video });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
    const opening = openSourceVideo(new Blob(["x"]));
    video.onerror?.();
    await expect(opening).rejects.toBeInstanceOf(ClipEditOpenError);
    vi.useFakeTimers();
    const seeking = seekVideo(video as unknown as HTMLVideoElement, 5);
    const seen = expect(seeking).rejects.toBeInstanceOf(ClipEditSeekError);
    await vi.advanceTimersByTimeAsync(8000);
    await seen;
    expect(clipEditErrorKey(new ClipEditOpenError())).toBe("cannotOpen");
    expect(clipEditErrorKey(new ClipEditSeekError())).toBe("cannotSeek");
    expect(clipEditErrorKey(new FastRenderUnsupportedError())).toBe("unsupported");
    for (const other of [new Error("cancelled"), "x", null]) expect(clipEditErrorKey(other)).toBeNull();
    // the dialog words both of its error slots with them, and the queue's cut notice too
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/const key = clipEditErrorKey\(err\);\s+if \(key\) return t\(key\);/);
    expect(dialog).toMatch(/\.catch\(\(err: unknown\) => live && setOpenError\(\{ error: err \}\)\)/);
    expect(dialog).toMatch(/\{failureText\(openError\.error, t\)\}/);
    expect(dialog).toMatch(/setRender\(\{ status: "error", message: failureText\(err, t\) \}\)/);
    expect(read("src/components/simulator/desktop/useRenderQueue.ts")).toMatch(/cutDeps\.onFailed\?\.\(job, message, err\)/);
    expect(read("src/components/simulator/sections/DesktopSection.tsx")).toMatch(/const key = clipEditErrorKey\(thrown\);\s+setNotice\(key \? t\("jobCutFailedWhy", \{ name: job\.name, reason: editor\(key\) \}\) : t\("jobCutFailed", \{ name: job\.name, error \}\)\);/);
    for (const loc of ["en", "pl", "es"]) {
      const m = JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string>; Desktop: Record<string, string> };
      for (const key of ["cannotOpen", "cannotSeek"]) {
        expect(m.ClipEditor[key], `${loc}.${key}`).toMatch(/^\S.*\.$/);
        expect(m.ClipEditor[key], `${loc}.${key}`).not.toMatch(/—| – |;|:/);
      }
      expect(m.Desktop.jobCutFailedWhy, loc).toMatch(/\{name\}[^{]*\. \{reason\} /);
    }
    const en = JSON.parse(read("messages/en.json")) as { ClipEditor: Record<string, string> };
    for (const loc of ["pl", "es"]) {
      const m = JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> };
      for (const key of ["cannotOpen", "cannotSeek", "framesLive", "progressLabel"]) expect(m.ClipEditor[key], `${loc}.${key}`).not.toBe(en.ClipEditor[key]);
    }
  });

  /** A <video> that seeks only when told: `land()` fires its `seeked` (the browser's own handler slot, as seekVideo uses it). */
  const seekable = (extra: Record<string, unknown> = {}) => {
    const video = { currentTime: 0, duration: 30, readyState: 4, seeking: false, onseeked: null as null | (() => void), ...extra };
    const land = () => video.onseeked?.();
    return { video, land, el: video as unknown as HTMLVideoElement };
  };
  /** Lets a few tasks run (yieldTask is a MessageChannel task, which fake timers do not hold back). */
  const tasks = async (n = 4) => {
    for (let i = 0; i < n; i++) await new Promise<void>((r) => setImmediate(r));
  };

  // --- seek-supersede --- a newer seek settles the one it replaces: an old seek's timeout never clears a newer seek's handler
  // --- cut-codec --- a queue job sets HEVC or AV1 for the page's fast export for as long as it runs: a cut made meanwhile in the
  // editor still asks for the fast export's own formats (H.264 in an MP4), which TikTok and Instagram take
  it("encodes the cut in H.264 whatever codec a queue job has set for the page's fast export", async () => {
    await sealWatermark(); // (the licence store settles before the page's globals are faked)
    const probed: string[] = [];
    vi.stubGlobal("window", {});
    vi.stubGlobal("VideoEncoder", { isConfigSupported: async (config: { codec: string }) => (probed.push(config.codec), { supported: true }) });
    vi.stubGlobal("AudioEncoder", { isConfigSupported: async () => ({ supported: true }) });
    for (const name of ["VideoFrame", "AudioData", "OfflineAudioContext"]) vi.stubGlobal(name, class {});
    const cancelled = new AbortController();
    cancelled.abort();
    try {
      for (const codec of ["av1", "hevc"] as const) {
        setDesktopExportCodec(codec);
        probed.length = 0;
        // the queue's own fast export writes that codec
        expect((await pickExportFormat(1080, 1920, 30))?.videoTrackCodec, codec).toBe(codec);
        // the editor's cut asks for H.264 (cancelled once its format is picked, before the source is opened)
        probed.length = 0;
        expect(await renderClipEdit({ source: new Blob([]), spec: DEFAULT_CLIP_EDIT, card: { title: "Make your own", note: "free" }, fanMade: null, signal: cancelled.signal })).toBeNull();
        expect(probed.length, codec).toBeGreaterThan(0);
        expect(probed.filter((c) => !c.startsWith("avc1")), codec).toEqual([]);
        expect((await pickExportFormat(1080, 1920, 30, "h264"))?.videoTrackCodec, codec).toBe("avc");
      }
    } finally {
      setDesktopExportCodec("h264");
      vi.unstubAllGlobals();
    }
  });

  it("lets a newer seek supersede the one under way, so an old seek's timeout never freezes the preview", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { video, land, el } = seekable();
    const state: Record<string, string> = {};
    const track = (name: string, p: Promise<void>) => void p.then(() => (state[name] = "resolved"), () => (state[name] = "rejected"));
    // a drag: three seeks, the first two superseded at once
    track("a", seekVideo(el, 1));
    track("b", seekVideo(el, 2));
    track("c", seekVideo(el, 3));
    await tasks();
    expect(state).toEqual({ a: "resolved", b: "resolved" });
    land();
    await tasks();
    expect(state.c).toBe("resolved");
    expect(video.onseeked).toBeNull();
    // another drag 7 s later: the first seeks' 8 s timers are gone, so they cannot clear this seek's handler
    await vi.advanceTimersByTimeAsync(7000);
    track("d", seekVideo(el, 4));
    await vi.advanceTimersByTimeAsync(1500);
    expect(video.onseeked).not.toBeNull();
    land();
    await tasks();
    expect(state.d).toBe("resolved");
    // a `seeked` that lands while a newer position is being sought is the old seek's: the newer one waits for its own
    track("e", seekVideo(el, 5));
    video.seeking = true;
    land();
    await tasks();
    expect(state.e).toBeUndefined();
    video.seeking = false;
    land();
    await tasks();
    expect(state.e).toBe("resolved");
    // a seek that never lands still fails on its own timer
    track("f", seekVideo(el, 6));
    await vi.advanceTimersByTimeAsync(8000);
    await tasks();
    expect(state.f).toBe("rejected");
  });

  // --- hidden-render --- a hidden tab runs no video frame callbacks and throttles timers: the seek settles one task later
  it("settles a seek one task after `seeked` on a hidden page, and waits for the frame callback on a shown one", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const frameCallbacks: (() => void)[] = [];
    const { land, el } = seekable({ requestVideoFrameCallback: (cb: () => void) => frameCallbacks.push(cb) });
    const settled = (p: Promise<void>) => {
      const s = { done: false };
      void p.then(() => (s.done = true));
      return s;
    };
    vi.stubGlobal("document", { visibilityState: "hidden" });
    const hidden = settled(seekVideo(el, 2));
    land();
    await tasks();
    expect(hidden.done).toBe(true); // no timer had to fire
    expect(frameCallbacks).toHaveLength(0);
    vi.stubGlobal("document", { visibilityState: "visible" });
    const shown = settled(seekVideo(el, 4));
    land();
    await tasks();
    expect(shown.done).toBe(false);
    expect(frameCallbacks).toHaveLength(1);
    frameCallbacks[0]();
    await tasks();
    expect(shown.done).toBe(true);
    // a shown page whose frame callback never comes falls back to 50 ms
    const late = settled(seekVideo(el, 6));
    land();
    await vi.advanceTimersByTimeAsync(50);
    await tasks();
    expect(late.done).toBe(true);
  });

  // --- cut-cancel --- Cancel after the frames: no file is saved or downloaded, and once it is saved the button says so
  it("drops a render cancelled while its file is finished, and turns Cancel into Saving while the file is saved", () => {
    const render = read("src/lib/clipEdit/render.ts");
    expect(render).toMatch(/await audioEncoder\.flush\(\);\s+if \(failure\) throw failure;\s+audioEncoder\.close\(\);\s+audioEncoder = null;\s+if \(signal\?\.aborted\) return null;/);
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    const start = dialog.slice(dialog.indexOf("const start = useCallback"), dialog.indexOf("const number = "));
    expect(start).toMatch(/if \(!result \|\| controller\.signal\.aborted\) return setRender\(\{ status: "idle" \}\);\s+setSaving\(true\);/);
    // nothing is saved, downloaded or offered before that check
    const check = start.indexOf("controller.signal.aborted");
    for (const step of ["desktop.bridge.render.save(", "downloadExport(", "offerPublishClip("]) expect(start.indexOf(step), step).toBeGreaterThan(check);
    expect(start).toMatch(/finally \{\s+abortRef\.current = null;\s+setSaving\(false\);/);
    // the same button, so a keyboard user keeps the focus: aria-disabled with no click while the file is saved
    expect(dialog).toMatch(/<button type="button" className=\{ghostBtn\} aria-disabled=\{saving \|\| undefined\} onClick=\{saving \? undefined : \(\) => abortRef\.current\?\.abort\(\)\} data-testid="clip-edit-cancel">\s+\{saving \? t\("saving"\) : t\("cancel"\)\}/);
    for (const loc of ["en", "pl", "es"]) expect((JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor.saving, loc).toMatch(/…$/);
  });

  // --- cut-cancel --- the queue's own cut: once its file is made it is saved, offered and announced, so its row's Cancel and
  // Cancel all leave it be, and the row says "Saving…" in the same aria-disabled button
  it("keeps the queue's cut once its file is made, and its row says Saving instead of a Cancel that would do nothing", () => {
    const queue = read("src/components/simulator/desktop/useRenderQueue.ts");
    const cut = queue.slice(queue.indexOf("if (result && !controller.signal.aborted) {"), queue.indexOf("} catch (err) {", queue.indexOf("if (result && !controller.signal.aborted) {")));
    expect(cut).toMatch(/^if \(result && !controller\.signal\.aborted\) \{\s+(\/\/[^\n]*\s+)?run\.saving = true;\s+setCutting\(\{ jobId: job\.id, progress: 1, saving: true \}\);/);
    // the save, the Publish offer and the announcement all come after the mark
    for (const step of ["bridge.render.save(", "offerPublishClip(", "cutDeps.onCut?.("]) expect(cut.indexOf(step), step).toBeGreaterThan(cut.indexOf("run.saving = true"));
    // a Cancel (the row's, or Cancel all) stops a cut only while it renders
    expect(queue).toMatch(/if \(cutRun\.current\?\.jobId === id && !cutRun\.current\.saving\) cutRun\.current\.controller\.abort\(\);/);
    expect(queue).toMatch(/if \(cutRun\.current && !cutRun\.current\.saving\) cutRun\.current\.controller\.abort\(\);/);
    expect(queue.match(/controller\.abort\(\)/g)).toHaveLength(2);
    const panel = read("src/components/simulator/desktop/QueuePanel.tsx");
    expect(panel).toMatch(/aria-disabled=\{\(cuttingJob\(job\) && queue\.cutting\?\.saving\) \|\| undefined\} onClick=\{cuttingJob\(job\) && queue\.cutting\?\.saving \? undefined : \(\) => queue\.cancel\(job\.id\)\}/);
    expect(panel).toMatch(/\{cuttingJob\(job\) && queue\.cutting\?\.saving \? t\("jobSaving"\) : t\("jobCancel"\)\}/);
    for (const loc of ["en", "pl", "es"]) {
      const d = (JSON.parse(read(`messages/${loc}.json`)) as { Desktop: Record<string, string>; ClipEditor: Record<string, string> });
      expect(d.Desktop.jobSaving, loc).toBe(d.ClipEditor.saving);
    }
  });

  // --- clip-a11y --- the sliders say their value as it is shown (25 %, 3.4 s), not the raw multiplier or a long decimal, and
  // are named by their label alone: read off the dialog as it renders, in English and in Polish
  it("gives every slider a value text as shown and a name that does not change with the value", () => {
    const source: ClipEditorSource = { blob: new Blob([]), name: "x.mp4" };
    for (const locale of ["en", "pl"] as const) {
      const editor = (JSON.parse(read(`messages/${locale}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor;
      const html = renderEditor(locale, source);
      // the default cut: from 3 s, 11 s of action, a crop-in of 25 %, a 1.5 s card; the preview at its start
      const sec = (written: string) => (locale === "pl" ? written.replace(".", ",") : written); // --- plate-redesign --- ("3,0 s" on the Polish page)
      const sliders: [string, string, string][] = [
        ["clip-edit-scrub", editor.scrub, sec("0.0 s")],
        ["clip-edit-startSec", editor.start, sec("3.0 s")],
        ["clip-edit-lengthSec", editor.length, sec("11.0 s")],
        ["clip-edit-zoom", editor.zoom, "25 %"],
        ["clip-edit-cardSec", editor.card, sec("1.5 s")],
      ];
      for (const [testId, name, value] of sliders) {
        const tag = tagOf(html, testId);
        expect(tag, `${locale} ${testId}`).toMatch(/^<input type="range"/);
        expect(attrOf(tag, "aria-label"), `${locale} ${testId}`).toBe(name);
        expect(attrOf(tag, "aria-valuetext"), `${locale} ${testId}`).toBe(value);
      }
      // the value on each slider's own line is the one said (--- plate-redesign --- the field draws its number and unit, and the
      // label holds the whole value for a screen reader; one the field cannot say, the crop-in's share, stands beside it in words)
      for (const [testId, name, value] of sliders.slice(1)) {
        const look = testId === "clip-edit-zoom" ? "num shrink-0 text-sm text-ink-3" : "num sr-only";
        expect(html, `${locale} ${name}`).toContain(`<span class="flex min-w-0 items-center">${name}</span><span class="${look}">${value}</span>`);
      }
      expect(html.match(/data-field-unit=""[^>]*>s</g), locale).toHaveLength(3);
    }
  });

  // --- cut-reedit --- a cut file shows its crop-in, hook, address and card already: the dialog only trims it, so what it saves
  // as a cut of the master (composeCutSpec) is the video it shows, and the file's own fan-made badge stays the one badge
  it("only trims a cut file: no crop-in, hook, address or card to set, and a line that says why", () => {
    const cut: ClipEditorSource = { blob: new Blob([]), name: "x-tiktok.mp4", mode: "fightLeague", cutFile: true, fanMadeBurned: true };
    for (const locale of ["en", "pl"] as const) {
      const editor = (JSON.parse(read(`messages/${locale}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor;
      const html = renderEditor(locale, cut, cutFileSpec(12));
      expect(attrOf(tagOf(html, "clip-edit-startSec"), "aria-valuetext"), locale).toBe(locale === "pl" ? "0,0 s" : "0.0 s");
      expect(attrOf(tagOf(html, "clip-edit-lengthSec"), "aria-valuetext"), locale).toBe(locale === "pl" ? "12,0 s" : "12.0 s");
      for (const testId of ["clip-edit-zoom", "clip-edit-cardSec", "clip-edit-hook", "clip-edit-url"]) expect(tagOf(html, testId), `${locale} ${testId}`).toBe("");
      expect(html, locale).not.toContain((editor as unknown as { ideas: Record<string, string> }).ideas.escape);
      expect(html, locale).toContain(`data-testid="clip-edit-intro">${editor.cutFileNote}</p>`);
      expect(html, locale).not.toContain(editor.intro);
      // any other source keeps every control and the usual intro
      const master = renderEditor(locale, { ...cut, cutFile: false });
      for (const testId of ["clip-edit-zoom", "clip-edit-cardSec", "clip-edit-hook", "clip-edit-url"]) expect(tagOf(master, testId), `${locale} ${testId}`).not.toBe("");
      expect(master, locale).toContain(`data-testid="clip-edit-intro">${editor.intro}</p>`);
    }
    // whatever the spec holds (a remembered look, a proposal), a cut file renders and saves start and length only
    const look: ClipEditSpec = { startSec: 2, lengthSec: 8, zoom: 1.3, hook: "Wait for it", url: "x.example", cardSec: 1.5 };
    expect(cutFileTrim(look)).toEqual({ startSec: 2, lengthSec: 8, zoom: 1, hook: "", url: "", cardSec: 0 });
    const parent: ClipEditSpec = { startSec: 6, lengthSec: 10, zoom: 1.3, hook: "Will it escape?", url: "x.example", cardSec: 1.5 };
    expect(composeCutSpec(parent, cutFileTrim(look))).toEqual({ ...parent, startSec: 8, lengthSec: 8 });
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/const own = cutFile \? cutFileTrim\(spec\) : spec;\s+const fitted = durationSec \? fitClipEdit\(own, durationSec\) : own;/);
  });

  // --- clip-a11y --- a render reports every few frames: only the phase and quarters of it reach the screen reader
  it("says the render's phase and its quarters in a live region that stays mounted, and shows the rest in a progressbar", () => {
    expect(liveProgress({ phase: "prepare", progress: 0.02 })).toEqual({ phase: "prepare", percent: 0 });
    const frames = Array.from({ length: 450 }, (_, i) => liveProgress({ phase: "frames", progress: 0.05 + (0.8 * (i + 1)) / 450 }));
    expect(new Set(frames.map((f) => f.percent))).toEqual(new Set([0, 25, 50, 75]));
    expect(liveProgress({ phase: "audio", progress: 0.9 })).toEqual({ phase: "audio", percent: 75 });
    expect(liveProgress({ phase: "finish", progress: 1 })).toEqual({ phase: "finish", percent: 75 });
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    // the old live region around the bar is gone; the bar is a progressbar
    expect(dialog).not.toMatch(/<div className="space-y-1" role="status">/);
    expect(dialog).toMatch(/role="progressbar" aria-label=\{t\("progressLabel"\)\} aria-valuemin=\{0\} aria-valuemax=\{100\} aria-valuenow=\{percent\}/);
    // the live region is outside the rendering block, so it is there before its words are
    const block = dialog.slice(dialog.indexOf('{render.status === "rendering" && ('), dialog.indexOf('{render.status === "done" && ('));
    expect(block).toMatch(/\)\}\s+<p className="sr-only" role="status" aria-live="polite" data-testid="clip-edit-live">\s+\{liveText\}\s+<\/p>\s+$/);
    expect(dialog).toMatch(/const live = render\.status === "rendering" \? liveProgress\(render\.progress\) : null;/);
    expect(dialog).toMatch(/live\.phase === "frames" \? t\("framesLive", \{ percent: live\.percent \}\)/);
    for (const loc of ["en", "pl", "es"]) expect((JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor.framesLive, loc).toContain("{percent}");
    // the region is in the dialog from its first render, empty, and it is the only one; no progressbar before a render
    for (const locale of ["en", "pl"] as const) {
      const html = renderEditor(locale, { blob: new Blob([]), name: "x.mp4" });
      expect(html, locale).toContain('<p class="sr-only" role="status" aria-live="polite" data-testid="clip-edit-live"></p>');
      expect(html.match(/role="status"/g), locale).toHaveLength(1);
      expect(html, locale).not.toContain('role="progressbar"');
    }
  });

  // --- clip-a11y --- Suggest with AI keeps a keyboard user's focus, and the AI's answer and the render's outcome are said
  // through the one live region that is there from the start (a region inserted with its words already in it is often not read)
  it("keeps the focus on Suggest while the AI is asked, and says its answer and the render's outcome in the mounted region", () => {
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    const at = dialog.indexOf('data-testid="clip-edit-suggest"');
    const suggest = dialog.slice(dialog.lastIndexOf("<button", at), at); // (its click is an arrow: no [^>] match)
    expect(suggest).toContain("aria-disabled={busy || undefined}");
    expect(suggest).toContain("onClick={busy ? undefined : () => void suggest()}");
    expect(suggest).not.toMatch(/\sdisabled=/);
    expect(dialog).toMatch(/const busy = rendering \|\| suggesting;/);
    // the region says the render's progress, the AI being asked, then the newest answer
    expect(dialog).toMatch(/const liveText = rendering \? progressText : suggesting \? t\("suggesting"\) : latest === "suggest" \? suggestedText : doneText;/);
    expect(dialog).toMatch(/setSuggestion\(\{ status: "running" \}\);\s+setLatest\("suggest"\);/);
    expect(dialog).toMatch(/setLatest\("render"\);[^\n]*\n\s+setRender\(\{ status: "rendering"/);
    // the visible lines show the same words without a role of their own: nothing is read twice, nothing is inserted live
    for (const id of ["clip-edit-done", "clip-edit-suggested"]) {
      const line = dialog.match(new RegExp(`<p[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? "";
      expect(line, id).not.toBe("");
      expect(line, id).not.toMatch(/role=|aria-live/);
    }
    expect(dialog).toMatch(/data-testid="clip-edit-done">\s+\{doneText\}/);
    expect(dialog.match(/role="status"/g)).toHaveLength(1);
    // the fallback for a missing summary, in every language, plain and without a placeholder
    for (const loc of ["en", "pl", "es"]) {
      const editor = (JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor;
      expect(editor.suggestedPlain, loc).toMatch(/^\S[^{}]*\.$/);
      expect(editor.suggestedPlain, loc).not.toMatch(/—| – |;/);
    }
    for (const loc of ["pl", "es"]) expect((JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor.suggestedPlain).not.toBe("The AI set the cut.");
    // Polish: "AI" is feminine across the catalogue (Lokalna AI, wbudowana AI): the editor's lines agree with it
    const plEditor = (JSON.parse(read("messages/pl.json")) as { ClipEditor: Record<string, string> }).ClipEditor;
    for (const [key, value] of Object.entries(plEditor)) if (typeof value === "string") expect(value, key).not.toMatch(/\bAI (nie )?\p{L}+ło\b/u);
    expect(plEditor.suggestedPlain).toBe("AI ustawiła cięcie.");
    expect(plEditor.suggestFailed).toBe("AI nie zaproponowała cięcia: {error}");
  });

  // --- clip-editor --- a seal that comes after the video (a licence renewal in flight) still draws the preview
  it("draws the preview once the seal is there, whichever comes first", () => {
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).not.toMatch(/sealRef/);
    expect(dialog).toMatch(/const \[seal, setSeal\] = useState<WatermarkSeal \| null>\(null\);/);
    expect(dialog).toMatch(/sealWatermark\(\)\.then\(\(sealed\) => live && setSeal\(sealed\)\)/);
    expect(dialog).toMatch(/if \(!canvas \|\| !opened \|\| durationSec === null \|\| rendering \|\| !seal\) return;/);
    expect(dialog).toMatch(/\}, \[scrub, [^\]]*\bseal\]\);/);
    expect(dialog).toMatch(/\{ seal, clipMs: tSec \* 1000, fanMade, cutFile, fanMadeBurned \}/);
  });
});

// --- review fix (unlimited-sizes) --- (plan step 15) the editor's Start, Length, Zoom and Card are uncapped like the panel's:
// a track that widens past its comfort range and a number field beside it (a cut could not pass 60 s, a crop-in 2× or a card 4 s)
describe("Clip editor: every number past its slider", () => {
  const KEYS = ["startSec", "lengthSec", "zoom", "cardSec"] as const;

  it("gives each a track named clipEdit:<key> and a number field, the wide track by default and the comfort one with Wide sliders off", () => {
    const source: ClipEditorSource = { blob: new Blob([]), name: "x.mp4" };
    const html = renderEditor("en", source);
    for (const key of KEYS) {
      expect(tagOf(html, `clip-edit-${key}`), key).toMatch(/^<input type="range"/);
      expect(attrOf(tagOf(html, `clip-edit-${key}-value`), "data-number-field"), key).toBe(`clipEdit:${key}`);
    }
    // before the source is open the start and the length keep their comfort ranges; the crop-in and the card widen
    for (const key of ["zoom", "cardSec"] as const) expect(attrOf(tagOf(html, `clip-edit-${key}`), "data-unlimited-slider"), key).toBe(`clipEdit:${key}`);
    for (const key of ["startSec", "lengthSec"] as const) expect(attrOf(tagOf(html, `clip-edit-${key}`), "max"), key).toBe(String(CLIP_EDIT_RANGES[key].max));
    // a spec past the old ends shows as typed: 90 s of action, a 3× crop-in, a 10 s card
    const far = renderEditor("en", source, { lengthSec: 90, zoom: 3, cardSec: 10 });
    expect(attrOf(tagOf(far, "clip-edit-lengthSec-value"), "value")).toBe("90");
    expect(attrOf(tagOf(far, "clip-edit-zoom-value"), "value")).toBe("3");
    expect(attrOf(tagOf(far, "clip-edit-cardSec-value"), "value")).toBe("10");
    expect(attrOf(tagOf(far, "clip-edit-zoom"), "aria-valuetext")).toBe("200 %");
    expect(attrOf(tagOf(far, "clip-edit-cardSec"), "aria-valuetext")).toBe("10.0 s");
    // Wide sliders off: the comfort tracks, the number fields still there
    const off = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale: "en", messages: JSON.parse(read("messages/en.json")), timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>,
        createElement(UnlimitedProvider as unknown as React.FC<{ on: boolean }>, { on: false }, createElement(ClipEditorDialog, { source, onClose: () => {} })),
      ),
    );
    for (const key of KEYS) {
      expect(tagOf(off, `clip-edit-${key}`), key).not.toContain("data-unlimited-slider");
      expect(attrOf(tagOf(off, `clip-edit-${key}`), "max"), key).toBe(String(CLIP_EDIT_RANGES[key].max));
      expect(tagOf(off, `clip-edit-${key}-value`), key).not.toBe("");
    }
  });

  it("ends the start's and the length's track at the source's own end, the card's where a cut's file does, and the crop-in's at the scalar ceiling", () => {
    // a 120 s source: the length's track goes on past 60 s to the room after the start (the old track stopped at 60 s)
    const length = clipEditTrack("lengthSec", 117);
    expect(length).toEqual({ range: CLIP_EDIT_RANGES.lengthSec, top: 117 });
    expect(hasWideTrack("clipEdit:lengthSec", length.range, length.top)).toBe(true);
    expect(sliderCeiling("clipEdit:lengthSec", length.range, length.top)).toBe(117);
    // a 1,000 s source: the start's track goes on to its last second
    expect(clipEditTrack("startSec", 999)).toEqual({ range: CLIP_EDIT_RANGES.startSec, top: 999 });
    // a 20 s source: the tracks end at the source, no wide part
    const short = clipEditTrack("lengthSec", 17);
    expect(short).toEqual({ range: { ...CLIP_EDIT_RANGES.lengthSec, max: 17 }, top: 17 });
    expect(hasWideTrack("clipEdit:lengthSec", short.range, short.top)).toBe(false);
    expect(clipEditTrack("startSec", 19).range.max).toBe(19);
    // no source yet: the comfort ranges only
    for (const key of ["startSec", "lengthSec"] as const) expect(clipEditTrack(key)).toEqual({ range: CLIP_EDIT_RANGES[key], top: CLIP_EDIT_RANGES[key].max });
    // the card: as long as a cut's file can be; the crop-in: the panel's scalar ceiling
    expect(CLIP_CARD_TOP_SEC).toBe(EXPORT_FRAME_CEILING / CLIP_EDIT_OUTPUT.fps);
    expect(clipEditTrack("cardSec")).toEqual({ range: CLIP_EDIT_RANGES.cardSec, top: CLIP_CARD_TOP_SEC });
    expect(clipEditTrack("zoom")).toEqual({ range: CLIP_EDIT_RANGES.zoom });
    expect(sliderCeiling("clipEdit:zoom", CLIP_EDIT_RANGES.zoom)).toBe(UNLIMITED_SLIDER_CEILING);
    // a typed length past the source is cut at the file's end; inside it, kept past the old 60 s
    const long = parseClipEdit({ ...DEFAULT_CLIP_EDIT, lengthSec: 200, zoom: 3, cardSec: 10 });
    expect([long.lengthSec, long.zoom, long.cardSec]).toEqual([200, 3, 10]);
    expect(fitClipEdit({ ...long, lengthSec: 90 }, 120).lengthSec).toBe(90);
    expect(fitClipEdit(long, 120).lengthSec).toBe(117);
  });

  it("ends a cut at the file's memory ceiling, frames and sound together; every cut inside it is as before", () => {
    expect(CLIP_EDIT_FRAME_CEILING).toBe(EXPORT_FRAME_CEILING);
    const huge = clipTimeline({ ...DEFAULT_CLIP_EDIT, cardSec: 1e9 }, 30);
    expect([huge.frames, huge.totalSec, huge.actionSec, huge.cardSec]).toEqual([EXPORT_FRAME_CEILING, EXPORT_FRAME_CEILING / 30, DEFAULT_CLIP_EDIT.lengthSec, 1e9]);
    expect(audioGainAt(huge, DEFAULT_CLIP_EDIT.lengthSec + 1)).toBe(0);
    const atCeiling = clipTimeline({ ...DEFAULT_CLIP_EDIT, lengthSec: 10, cardSec: EXPORT_FRAME_CEILING / 30 - 10 }, 30);
    expect([atCeiling.frames, atCeiling.totalSec]).toEqual([EXPORT_FRAME_CEILING, EXPORT_FRAME_CEILING / 30]);
    expect(clipTimeline(DEFAULT_CLIP_EDIT, 30)).toEqual({ actionSec: 11, cardSec: 1.5, fadeStartSec: 11 - CARD_FADE_SEC, totalSec: 12.5, frames: 375 });
  });
});

// --- cut-keeps-ending --- (round five S2.2) Edit on a clip just exported opens on a cut that keeps the run's ending: the
// export carries its beats (its first impact, the run's end when it fell inside the file, whether it is whole loops), the
// rule cut ends just after the ending, a cut dragged short is told and moved back, and My last cut restores the cut before.
describe("Clip editor: the cut keeps the ending", () => {
  /** A 28.7 s fast export whose run ended at 26.5 s, its first hit at 0.6 s. */
  const run = (over: Partial<Parameters<typeof beatsOfExport>[0]> = {}) => beatsOfExport({ durationSec: 28.7, mode: "classic", firstImpactSec: 0.6, runEndSec: 26.5, seamlessLoop: false, ...over });
  const remembered: ClipEditSpec = { ...DEFAULT_CLIP_EDIT, zoom: 1.3, hook: "Which ball stops last?", url: "smoke.example" };

  it("reads an export's beats: the ending is resolved only when the run ended inside the file, and the export sets no hook", () => {
    const b = run();
    expect(b).toEqual({ durationSec: 28.7, mode: "classic", firstImpactSec: 0.6, payoffSec: 26.5, cutGapSec: null, ending: "resolved", seamlessLoop: false, hook: null });
    expect(endingSecOf(b)).toBe(26.5);
    // the run went on past the file, or was not seen ending: no ending to keep
    for (const runEndSec of [30, null]) {
      const open = run({ runEndSec });
      expect(open.ending, String(runEndSec)).toBeNull();
      expect(open.hook).toBeNull();
      expect(endingSecOf(open)).toBeNull();
      expect(hasCutRule(open)).toBe(false);
    }
    // a run that ends on the file's last frame is inside it
    expect(run({ runEndSec: 28.7 }).ending).toBe("resolved");
    // nothing measured: the numbers are null, never NaN
    expect(beatsOfExport({ durationSec: Number.NaN, mode: "lines", firstImpactSec: Number.NaN, runEndSec: Number.NaN, seamlessLoop: false })).toMatchObject({ durationSec: 0, firstImpactSec: null, payoffSec: null, ending: null });
    // a whole-loop export: no ending to keep, the whole file is the cut
    const loop = run({ seamlessLoop: true });
    expect(endingSecOf(loop)).toBeNull();
    expect(hasCutRule(loop)).toBe(true);
  });

  it("opens a new clip with an ending on a cut of 8 to 15 s that ends just after it, keeping the remembered look", () => {
    const cut = openingCut(run(), remembered, true);
    expect(cut).toEqual({ ...remembered, startSec: 13, lengthSec: 15 });
    expect(cut.startSec + cut.lengthSec).toBeGreaterThanOrEqual(26.5);
    expect(cut.startSec + cut.lengthSec).toBeLessThanOrEqual(28.7);
    expect(endingPlace(cut, run())).toBe("in");
    // the crop-in is the creator's own (1.3), not the AI's nearest step (1.25)
    expect(cut.zoom).toBe(1.3);
    // a short file: the cut keeps at least 8 s when the file has them
    const short = openingCut(run({ durationSec: 9.5, runEndSec: 9, firstImpactSec: 2 }), remembered, true);
    expect(short.lengthSec).toBeGreaterThanOrEqual(8);
    expect(short.startSec + short.lengthSec).toBeCloseTo(9.5, 5);
    // the 36.4 s run of the smoke suite's address, exported whole (36.9 s): the cut is 15 s and ends at the file's end
    const smoke = openingCut(beatsOfExport({ durationSec: 36.9167, mode: "classic", firstImpactSec: 0.4, runEndSec: 36.4167, seamlessLoop: false }), remembered, true);
    expect([smoke.startSec, smoke.lengthSec]).toEqual([21.9, 15]);
  });

  it("opens on the remembered cut with no beats, no ending in the file, or on a second open; a loop keeps the whole file", () => {
    expect(openingCut(null, remembered, true)).toBe(remembered);
    expect(openingCut(undefined, remembered, true)).toBe(remembered);
    expect(openingCut(run(), remembered, false)).toBe(remembered);
    expect(openingCut(run({ runEndSec: null }), remembered, true)).toBe(remembered);
    const loop = openingCut(run({ seamlessLoop: true }), remembered, true);
    expect(loop).toEqual({ ...remembered, startSec: 0, lengthSec: 28.7, cardSec: 0 });
  });

  it("warns for a cut that ends before the ending or starts after it, and Keep the ending moves the same length to end just after it", () => {
    const b = run();
    const short: ClipEditSpec = { ...remembered, startSec: 10, lengthSec: 10 };
    expect(endingPlace(short, b)).toBe("before");
    expect(cutProblems(short, b)).toHaveLength(1);
    const kept = keepEnding(short, b, 28.7);
    expect(kept).toEqual({ ...short, startSec: 18 });
    expect(endingPlace(kept, b)).toBe("in");
    expect(cutProblems(kept, b)).toEqual([]);
    const late: ClipEditSpec = { ...remembered, startSec: 27, lengthSec: 1.7 };
    expect(endingPlace(late, b)).toBe("after");
    expect(cutProblems(late, b)).toHaveLength(1);
    expect(endingPlace(keepEnding(late, b, 28.7), b)).toBe("in");
    // a length longer than the room before the end starts at 0
    expect(keepEnding({ ...remembered, startSec: 5, lengthSec: 40 }, b, 28.7)).toMatchObject({ startSec: 0, lengthSec: 28.7 });
    // an ending on the file's last frame is still inside the moved cut
    const atEnd = run({ durationSec: 36.92, runEndSec: 36.9 });
    expect(endingPlace(keepEnding({ ...remembered, startSec: 2, lengthSec: 4 }, atEnd, 36.92), atEnd)).toBe("in");
    // no ending: nothing moves and nothing warns
    expect(keepEnding(short, run({ runEndSec: null }), 28.7)).toBe(short);
    expect(endingPlace(short, run({ runEndSec: null }))).toBeNull();
  });

  it("opens the dialog on the rule's cut once per clip, with its line, the ending mark, Suggest a cut and My last cut", () => {
    const beats = run();
    const source: ClipEditorSource = { blob: new Blob([]), name: "x.webm", mode: "classic" };
    const open = (b: ClipBeats | null, locale: "en" | "pl" = "en", initialSpec?: Partial<ClipEditSpec>, from: ClipEditorSource = source) =>
      renderToStaticMarkup(
        createElement(
          NextIntlClientProvider,
          { locale, messages: JSON.parse(read(`messages/${locale}.json`)), timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>,
          createElement(ClipEditorDialog, { source: from, onClose: () => {}, beats: b, initialSpec }),
        ),
      );
    const en = (JSON.parse(read("messages/en.json")) as { ClipEditor: Record<string, string> }).ClipEditor;
    const html = open(beats);
    expect(attrOf(tagOf(html, "clip-edit-startSec-value"), "value")).toBe("13");
    expect(attrOf(tagOf(html, "clip-edit-lengthSec-value"), "value")).toBe("15");
    expect(html).toContain(en.cutSuggested.replace("{seconds}", "15.0").replace("{end}", "26.5"));
    expect(attrOf(tagOf(html, "clip-edit-ending-mark"), "data-ending-sec")).toBe("26.5");
    expect(attrOf(tagOf(html, "clip-edit-ending-mark"), "data-in-cut")).toBe("true");
    // --- review fix --- My last cut is there only when a cut was stored before: nothing stored, nothing of the user's to bring back
    expect(tagOf(html, "clip-edit-suggest-cut")).not.toBe("");
    expect(tagOf(html, "clip-edit-last-cut")).toBe("");
    const stored = new Map<string, string>([[CLIP_EDIT_STORAGE_KEY, JSON.stringify({ ...DEFAULT_CLIP_EDIT, startSec: 2, lengthSec: 4 })]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
    try {
      const withStored = open(run());
      for (const id of ["clip-edit-suggest-cut", "clip-edit-last-cut"]) expect(tagOf(withStored, id), id).not.toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(tagOf(html, "clip-edit-keep-ending")).toBe("");
    expect(tagOf(html, "clip-edit-ending-warning")).toBe("");
    // a source with no beats, and a cut file's trim, open as they did
    for (const plain of [open(null), open(beats, "en", cutFileSpec(28.7), { ...source, cutFile: true })]) {
      for (const id of ["clip-edit-suggest-cut", "clip-edit-last-cut", "clip-edit-ending-mark"]) expect(tagOf(plain, id), id).toBe("");
    }
    expect(attrOf(tagOf(open(null), "clip-edit-startSec-value"), "value")).toBe(String(DEFAULT_CLIP_EDIT.startSec));
    // in Polish the line is the Polish one
    const pl = (JSON.parse(read("messages/pl.json")) as { ClipEditor: Record<string, string> }).ClipEditor;
    expect(open(run({ durationSec: 30, runEndSec: 20 }), "pl")).toContain(pl.cutSuggested.replace("{seconds}", "15,0").replace("{end}", "20,0"));
    // the rule is not the AI and says nothing about views
    for (const loc of ["en", "pl", "es"]) {
      const m = (JSON.parse(read(`messages/${loc}.json`)) as { ClipEditor: Record<string, string> }).ClipEditor;
      for (const key of ["suggestCut", "cutSuggested", "lastCut", "endsBefore", "startsAfter", "keepEnding", "endingMark", "loopWhole"]) {
        expect(m[key], `${loc} ${key}`).toBeTruthy();
        expect(m[key], `${loc} ${key}`).not.toMatch(/\b(AI|IA)\b|view|wyświetl|visualiz/i);
      }
    }
  });

  it("carries the beats from the fast export to the editor: the result's run end, the offer and the Publish block's prop", () => {
    const blob = new Blob([new Uint8Array([1])], { type: "video/webm" });
    resetPublishClips();
    expect(offerPublishClip({ blob, name: "a", source: "fast", beats: run() }).beats).toEqual(run());
    expect(offerPublishClip({ blob, name: "b", source: "recording" })).not.toHaveProperty("beats");
    resetPublishClips();
    const fast = read("src/lib/recording/fastRender.ts");
    expect(fast).toMatch(/runEndSec\?: number;/);
    expect(fast).toMatch(/\.\.\.\(tracker\.finishedAt !== null \? \{ runEndSec: tracker\.finishedAt \/ 1000 \} : \{\}\)/);
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toMatch(/source: "fast",[^\n]*beats: beatsOfExport\(\{ durationSec: result\.durationSec, mode: s\.mode, firstImpactSec: result\.features \? measuredFirstImpactSec\(result\.features\) : null, runEndSec: result\.runEndSec \?\? null, seamlessLoop: wholeLoopExport\(result\.loopCycles\) \}\)/);
    expect(sim).not.toMatch(/seamlessLoop: result\.loopCycles !== undefined/);
    const publish = read("src/components/simulator/sections/PublishSection.tsx");
    expect(publish).toMatch(/onClose=\{\(\) => setEditing\(null\)\} beats=\{editing\.beats \?\? null[^}]*\} desktop=/);
    // the rule opens a cut only without a handed cut and without the app's AI
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    expect(dialog).toMatch(/const ruleOn = !!beats && !cutFile && !desktop\?\.suggest;/);
    expect(dialog).toMatch(/openingCut\(ruleOn && !initialSpec \? beats : null, remembered, !!beats && !openedBeats\.has\(beats\)\)/);
  });

  // --- cut-keeps-ending --- (review fix) the rule's start and length are never remembered; a looping mode's export with no whole
  // cycle is no loop; My last cut is the stored cut only; the slot keeps its height; the AI's line stays under its button
  it("remembers an edit of the look on the rule's cut with the cut remembered before, and a start or length the user sets as shown", () => {
    const saved: ClipEditSpec = { ...remembered, startSec: 3, lengthSec: 11 };
    const opened = openingCut(run(), saved, true);
    expect([opened.startSec, opened.lengthSec]).toEqual([13, 15]);
    // a hook typed on the rule's cut: the hook is remembered, the start and length stay the remembered 3 s and 11 s
    const hooked = rememberedEdit(saved, { ...opened, hook: "New hook typed here" }, { startSec: true, lengthSec: true });
    expect(hooked).toEqual({ ...saved, hook: "New hook typed here" });
    // so the next clip with no ending (a 10 s file) opens on 3 s for 7 s, not on the rule's start pushed to the file's end
    expect(openingCut(run({ durationSec: 10, runEndSec: null }), hooked, true)).toBe(hooked);
    expect(fitClipEdit(hooked, 10)).toMatchObject({ startSec: 3, lengthSec: 7 });
    // a length the user types is theirs, the rule's start is not
    expect(rememberedEdit(saved, { ...opened, lengthSec: 10 }, { startSec: true, lengthSec: false })).toMatchObject({ startSec: 3, lengthSec: 10 });
    // a cut the user set wholly is remembered as shown
    const own = { ...opened, startSec: 20, lengthSec: 9, zoom: 1.5 };
    expect(rememberedEdit(saved, own, { startSec: false, lengthSec: false })).toEqual(own);
    // the dialog saves what rememberedEdit gives, marks a start or length the user sets as theirs, and the rule's tools as the rule's
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    // (closing fix: the rule's parts are ruleCutParts, the start, the length and a loop's card, and a card the user sets is theirs)
    expect(dialog).toMatch(/const fromRuleRef = useRef<RuleCutParts>\(openedOnRule && beats \? ruleCutParts\(beats\) : \{ startSec: false, lengthSec: false \}\);/);
    expect(dialog).toMatch(/if \(key === "startSec" \|\| key === "lengthSec" \|\| key === "cardSec"\) fromRuleRef\.current = \{ \.\.\.fromRuleRef\.current, \[key\]: false \};\s+const next = rememberedEdit\(savedRef\.current, shown, fromRuleRef\.current\);\s+savedRef\.current = next;\s+if \(!source\.cutFile\) saveClipEdit\(next\);/);
    expect(dialog).toMatch(/if \(next\.startSec !== shown\.startSec \|\| next\.lengthSec !== shown\.lengthSec \|\| next\.cardSec !== shown\.cardSec\) return setSpec\(shown\);/);
    expect(dialog).toMatch(/ruleTool\(ruleCut\(fileBeats, specRef\.current\), ruleCutParts\(fileBeats\)\)/);
    expect(dialog).toMatch(/ruleTool\(keepEnding\(specRef\.current, fileBeats, durationSec \?\? 0\), \{ \.\.\.fromRuleRef\.current, startSec: true \}\)/);
    // My last cut brings back the remembered start and length only: a hook typed in this dialog stays
    expect(dialog).toMatch(/ruleTool\(\{ \.\.\.specRef\.current, startSec: remembered\.startSec, lengthSec: remembered\.lengthSec \}, \{ \.\.\.fromRuleRef\.current, startSec: false, lengthSec: false \}\)/);
    expect(dialog).not.toMatch(/setSpec\(remembered\)/);
  });

  // --- cut-keeps-ending --- (closing fix) a loop's cut has no End card: that card is the rule's, never remembered
  it("keeps the End card remembered before when a look is edited on a loop's cut, and a card the user sets as shown", () => {
    const saved: ClipEditSpec = { ...remembered, startSec: 3, lengthSec: 11, cardSec: 1.5 };
    const loop = run({ durationSec: 12, runEndSec: null, seamlessLoop: true });
    const opened = openingCut(loop, saved, true);
    expect([opened.startSec, opened.lengthSec, opened.cardSec]).toEqual([0, 12, 0]);
    expect(ruleCutParts(loop)).toEqual({ startSec: true, lengthSec: true, cardSec: true });
    expect(ruleCutParts(run())).toEqual({ startSec: true, lengthSec: true, cardSec: false });
    // a hook typed on the loop's cut: the hook is remembered, the start, the length and the card stay the remembered ones
    const hooked = rememberedEdit(saved, { ...opened, hook: "typed" }, ruleCutParts(loop));
    expect(hooked).toEqual({ ...saved, hook: "typed" });
    // so the next clip with an ending opens with the End card of 1.5 s, not with none
    expect(openingCut(run({ durationSec: 36.9, runEndSec: 36.4 }), hooked, true).cardSec).toBe(1.5);
    // a card the user sets on the loop's cut is theirs
    expect(rememberedEdit(saved, { ...opened, cardSec: 0.5 }, { ...ruleCutParts(loop), cardSec: false })).toMatchObject({ startSec: 3, lengthSec: 11, cardSec: 0.5 });
    // a cut with an ending keeps the card on screen, and an edit on it remembers that card as it is
    expect(rememberedEdit(saved, { ...openingCut(run(), saved, true), hook: "typed" }, ruleCutParts(run())).cardSec).toBe(1.5);
  });

  it("treats only an export of one whole cycle or more as a loop, and knows when a cut was stored", () => {
    for (const [cycles, loop] of [[undefined, false], [null, false], [0, false], [1, true], [3, true]] as const) expect(wholeLoopExport(cycles), String(cycles)).toBe(loop);
    // a looping mode cut at its set length before its first seam (no cycle), its run not ended: no rule, the remembered cut
    const noCycle = run({ durationSec: 10, runEndSec: null, seamlessLoop: wholeLoopExport(0) });
    expect(hasCutRule(noCycle)).toBe(false);
    expect(openingCut(noCycle, remembered, true)).toBe(remembered);
    // with a whole cycle: the whole file, no card
    expect(openingCut(run({ durationSec: 10, runEndSec: null, seamlessLoop: wholeLoopExport(1) }), remembered, true)).toEqual({ ...remembered, startSec: 0, lengthSec: 10, cardSec: 0 });
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(hasStoredClipEdit(storage)).toBe(false);
    saveClipEdit(DEFAULT_CLIP_EDIT, storage);
    expect(hasStoredClipEdit(storage)).toBe(true);
    expect(hasStoredClipEdit(null)).toBe(false);
    expect(hasStoredClipEdit({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toBe(false);
  });

  it("keeps the ending of an export as the export makes it: the run's end half a second before the file's", () => {
    // the end tracker stops the render END_STOP_DELAY_MS (0.5 s) after the run's end: the ending is in the file's last half second
    for (const durationSec of [9.5, 20, 36.9]) {
      const b = run({ durationSec, runEndSec: durationSec - 0.5, firstImpactSec: 0.4 });
      const cut = openingCut(b, remembered, true);
      expect(endingPlace(cut, b), String(durationSec)).toBe("in");
      expect(cut.startSec + cut.lengthSec, String(durationSec)).toBeCloseTo(durationSec, 5);
      expect(cut.lengthSec).toBeGreaterThanOrEqual(Math.min(8, durationSec));
      expect(cut.lengthSec).toBeLessThanOrEqual(15);
      // dragged short, then kept: the same length, ending at the file's end
      const kept = keepEnding({ ...cut, lengthSec: 4 }, b, durationSec);
      expect(endingPlace(kept, b)).toBe("in");
      expect(kept.lengthSec).toBe(4);
      expect(ruleCut(b, remembered)).toEqual(cut);
    }
  });

  it("keeps the cut's slot one height in every state, and leaves the app's AI answer under its own button", () => {
    const dialog = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    const at = dialog.indexOf('data-testid="clip-edit-cut-slot"');
    expect(at).toBeGreaterThan(0);
    const slot = dialog.slice(at, dialog.indexOf("{!cutFile && (", at));
    // the warning with its button is there unseen, in the same grid cell as the line and the warning shown
    expect(slot).toMatch(/<div aria-hidden="true" className="invisible \[grid-area:1\/1\] flex flex-wrap items-center gap-x-2 gap-y-1\.5">/);
    expect(slot).toMatch(/<button type="button" tabIndex=\{-1\} className=\{ghostBtn\}>\s+\{t\("keepEnding"\)\}/);
    expect(slot.match(/\[grid-area:1\/1\]/g)).toHaveLength(3);
    // no testid on the unseen copy: the warning and Keep the ending are found only when shown, and the warning is announced
    expect(slot.match(/data-testid="clip-edit-keep-ending"/g)).toHaveLength(1);
    expect(slot).toMatch(/<p className="text-warn" role="alert" data-testid="clip-edit-ending-warning">/);
    // the button row holds Suggest a cut and My last cut only
    const row = dialog.slice(dialog.indexOf('data-testid="clip-edit-suggest-cut"') - 400, at);
    expect(row).not.toContain("clip-edit-keep-ending");
    // the AI's answer is under the Render row's neighbours, where it was, and only outside the rule
    expect(dialog).toMatch(/\{!ruleShown && suggestion\.status === "done" && \(\s+<p className="text-xs text-ink-2" data-testid="clip-edit-suggested">\s+\{suggestedText\}/);
    expect(dialog.indexOf('{!ruleShown && suggestion.status === "done"')).toBeGreaterThan(dialog.indexOf('data-testid="clip-edit-done"'));
    expect(dialog.indexOf('{!ruleShown && suggestion.status === "done"')).toBeLessThan(dialog.indexOf("{errorMessage && ("));
  });
});
